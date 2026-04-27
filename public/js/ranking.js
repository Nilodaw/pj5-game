// ranking.js — XHR2 amb ArrayBuffer (dades binàries) + JSON

document.addEventListener('DOMContentLoaded', () => {
  loadRankingWithXHR();
});

// XHR2: carrega el ranking com a ArrayBuffer (dades binàries) i el descodifica
function loadRankingWithXHR() {
  const tbody = document.getElementById('ranking-body');
  const xhr = new XMLHttpRequest();

  xhr.open('GET', '/game/api/ranking', true);

  // XHR2: sol·licitem la resposta com a ArrayBuffer (tipus binari)
  xhr.responseType = 'arraybuffer';

  xhr.onprogress = function (event) {
    if (event.lengthComputable) {
      const percent = Math.round((event.loaded / event.total) * 100);
      tbody.innerHTML = `<tr><td colspan="5">Carregant... ${percent}%</td></tr>`;
    }
  };

  xhr.onload = function () {
    if (xhr.status >= 200 && xhr.status < 300) {
      // XHR2: rebem un ArrayBuffer i el descodifiquem a text amb TextDecoder
      const buffer = xhr.response;
      const decoder = new TextDecoder('utf-8');
      const jsonText = decoder.decode(new Uint8Array(buffer));

      let data;
      try {
        data = JSON.parse(jsonText);
      } catch (e) {
        tbody.innerHTML = '<tr><td colspan="5">Error parsejant la resposta</td></tr>';
        return;
      }

      if (!data || !data.ok) {
        tbody.innerHTML = '<tr><td colspan="5">Error carregant el rànquing</td></tr>';
        return;
      }

      renderRanking(data.users);

      // XHR2: processem el buffer binari per analitzar els bytes rebuts
      logBinaryStats(buffer);

    } else {
      tbody.innerHTML = `<tr><td colspan="5">Error HTTP ${xhr.status}</td></tr>`;
    }
  };

  xhr.onerror = function () {
    tbody.innerHTML = '<tr><td colspan="5">Error de xarxa amb XMLHttpRequest</td></tr>';
  };

  xhr.ontimeout = function () {
    tbody.innerHTML = "<tr><td colspan='5'>Temps d'espera superat</td></tr>";
  };

  xhr.timeout = 8000;
  xhr.send();
}

// XHR2: processem el buffer binari (ArrayBuffer) per analitzar els bytes rebuts
function logBinaryStats(buffer) {
  const bytes = new Uint8Array(buffer);
  const totalBytes = bytes.length;
  let nonAsciiBytes = 0;

  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] > 127) nonAsciiBytes++;
  }

  console.log(`[XHR2 ArrayBuffer] Bytes rebuts: ${totalBytes}`);
  console.log(`[XHR2 ArrayBuffer] Bytes no-ASCII (UTF-8 multibyte): ${nonAsciiBytes}`);
}

function renderRanking(users) {
  const tbody = document.getElementById('ranking-body');
  tbody.innerHTML = '';

  if (!users || users.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5">No hi ha usuaris encara</td></tr>';
    return;
  }

  users.forEach((user, index) => {
    const tr = document.createElement('tr');

    const tdPos = document.createElement('td');
    tdPos.textContent = index + 1;

    const tdUsername = document.createElement('td');
    tdUsername.textContent = user.username;

    const tdGames = document.createElement('td');
    tdGames.textContent = user.gamesPlayed ?? 0;

    const tdWins = document.createElement('td');
    tdWins.textContent = user.wins ?? 0;

    const tdDraws = document.createElement('td');
    tdDraws.textContent = user.draws ?? 0;

    tr.appendChild(tdPos);
    tr.appendChild(tdUsername);
    tr.appendChild(tdGames);
    tr.appendChild(tdWins);
    tr.appendChild(tdDraws);

    tbody.appendChild(tr);
  });
}