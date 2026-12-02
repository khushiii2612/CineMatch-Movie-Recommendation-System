from pathlib import Path
from flask import Flask, jsonify, request, send_from_directory
import pandas as pd
from sklearn.metrics.pairwise import cosine_similarity
from sklearn.neighbors import NearestNeighbors

BASE = Path(__file__).resolve().parent
app = Flask(__name__, static_folder=str(BASE), static_url_path='')
model = None


def load_model():
    global model
    if model is not None:
        return model
    movies_path, ratings_path = BASE / 'movies.csv', BASE / 'ratings.csv'
    if not movies_path.exists() or not ratings_path.exists():
        raise FileNotFoundError('Place movies.csv and ratings.csv next to app.py')

    movies = pd.read_csv(movies_path).dropna(subset=['movieId', 'title'])
    ratings = pd.read_csv(ratings_path).dropna(subset=['userId', 'movieId', 'rating'])
    movies = movies.drop_duplicates(subset='movieId')
    ratings = ratings.drop_duplicates(subset=['userId', 'movieId'], keep='last')
    ratings = ratings[ratings['rating'].between(0.5, 5.0)]
    counts = ratings.groupby('movieId')['rating'].count()
    eligible = counts[counts >= 20].index
    filtered = ratings[ratings['movieId'].isin(eligible)]
    matrix = filtered.pivot_table(index='movieId', columns='userId', values='rating').fillna(0)
    if matrix.empty:
        raise ValueError('Not enough ratings to build recommendations (20 ratings per movie required).')
    similarity = pd.DataFrame(cosine_similarity(matrix), index=matrix.index, columns=matrix.index)
    available = movies[movies['movieId'].isin(matrix.index)].copy()
    available = available.sort_values('title').reset_index(drop=True)
    lookup = movies.set_index('movieId')['title']
    model = {'similarity': similarity, 'available': available, 'lookup': lookup, 'movie_count': len(movies), 'ratings_count': len(ratings)}
    return model


@app.get('/')
def home():
    return send_from_directory(BASE, 'index.html')


@app.get('/api/movies')
def search_movies():
    try:
        m = load_model()
        query = request.args.get('q', '').strip()
        matches = m['available']
        if query:
            matches = matches[matches['title'].str.contains(query, case=False, regex=False, na=False)]
        results = matches.head(12)[['movieId', 'title']].to_dict(orient='records')
        return jsonify({'movies': results, 'total_available': len(m['available'])})
    except (FileNotFoundError, ValueError) as exc:
        return jsonify({'error': str(exc)}), 503


@app.post('/api/recommend')
def recommend():
    try:
        m = load_model()
        payload = request.get_json(silent=True) or {}
        movie_id = payload.get('movieId')
        if movie_id is None:
            query = str(payload.get('movie', '')).strip()
            if not query:
                return jsonify({'error': 'Enter a movie name.'}), 400
            matches = m['available'][m['available']['title'].str.contains(query, case=False, regex=False, na=False)]
            if matches.empty:
                return jsonify({'error': 'Movie not found. Try a different title.'}), 404
            movie_id = int(matches.iloc[0]['movieId'])
        else:
            try:
                movie_id = int(movie_id)
            except (TypeError, ValueError):
                return jsonify({'error': 'Invalid movie ID.'}), 400
        if movie_id not in m['similarity'].index:
            return jsonify({'error': 'Movie not found in the recommendation model.'}), 404
        scores = m['similarity'].loc[movie_id].drop(index=movie_id).nlargest(5)
        results = [{'title': str(m['lookup'].loc[idx]), 'score': round(float(score), 4)} for idx, score in scores.items()]
        return jsonify({'selected': str(m['lookup'].loc[movie_id]), 'recommendations': results})
    except (FileNotFoundError, ValueError) as exc:
        return jsonify({'error': str(exc)}), 503


if __name__ == '__main__':
    print('Open http://127.0.0.1:5000 in your browser')
    app.run(debug=True, host='127.0.0.1', port=5000)
