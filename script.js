const input = document.getElementById('movieInput');
const suggestions = document.getElementById('suggestions');
const statusBox = document.getElementById('status');
const recommendBtn = document.getElementById('recommendBtn');
const results = document.getElementById('results');
const movieGrid = document.getElementById('movieGrid');
let selectedId = null;
let searchTimer;

function setStatus(message, error = false) {
  statusBox.textContent = message;
  statusBox.classList.toggle('error', error);
}

async function readJson(response) {
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Something went wrong.');
  return data;
}

// Searching movie titles
input.addEventListener('input', () => {
  selectedId = null;
  clearTimeout(searchTimer);
  suggestions.classList.add('hidden');
  const query = input.value.trim();
  if (query.length < 2) return;
  searchTimer = setTimeout(async () => {
    try {
      const data = await readJson(await fetch(`/api/movies?q=${encodeURIComponent(query)}`));
      if (input.value.trim() !== query) return;
      suggestions.replaceChildren();
      for (const movie of data.movies) {
        const option = document.createElement('button');
        option.type = 'button';
        option.setAttribute('role', 'option');
        option.textContent = movie.title;
        option.addEventListener('click', () => {
          input.value = movie.title;
          selectedId = movie.movieId;
          suggestions.classList.add('hidden');
        });
        suggestions.appendChild(option);
      }
      suggestions.classList.toggle('hidden', data.movies.length === 0);
    } catch (err) { setStatus(err.message, true); }
  }, 250);
});

document.addEventListener('click', (event) => {
  if (!event.target.closest('.input-wrap')) suggestions.classList.add('hidden');
});

document.querySelectorAll('[data-movie]').forEach(button => {
  button.addEventListener('click', () => {
    input.value = button.dataset.movie;
    selectedId = null;
    getRecommendations();
  });
});

// Displaying recommendations
function showRecommendations(data) {
  movieGrid.replaceChildren();
  document.getElementById('selectedMovie').textContent = `Because you liked ${data.selected}`;
  data.recommendations.forEach((movie, index) => {
    const card = document.createElement('article');
    card.className = 'movie-card';
    const rank = document.createElement('span');
    rank.className = 'card-rank';
    rank.textContent = `#0${index + 1}`;
    const icon = document.createElement('div');
    icon.className = 'card-icon';
    icon.textContent = '🎞️';
    const title = document.createElement('h3');
    title.textContent = movie.title;
    const score = document.createElement('div');
    score.className = 'score';
    const label = document.createTextNode('Similarity ');
    const strong = document.createElement('strong');
    strong.textContent = `${(movie.score * 100).toFixed(1)}%`;
    score.append(label, strong);
    const track = document.createElement('div');
    track.className = 'score-track';
    const fill = document.createElement('span');
    fill.style.width = `${Math.max(0, Math.min(100, movie.score * 100))}%`;
    track.appendChild(fill);
    card.append(rank, icon, title, score, track);
    movieGrid.appendChild(card);
  });
  results.classList.remove('hidden');
  results.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// Calling the Flask API
async function getRecommendations() {
  const movie = input.value.trim();
  if (!movie) { setStatus('Please enter a movie name.', true); return; }
  setStatus('Finding movies for you...');
  suggestions.classList.add('hidden');
  recommendBtn.disabled = true;
  results.classList.add('hidden');
  try {
    const response = await fetch('/api/recommend', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(selectedId !== null ? { movieId: selectedId } : { movie })
    });
    const data = await readJson(response);
    setStatus('');
    showRecommendations(data);
  } catch (err) { setStatus(err.message, true); }
  finally { recommendBtn.disabled = false; }
}

recommendBtn.addEventListener('click', getRecommendations);
input.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') getRecommendations();
});
