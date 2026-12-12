/**
 * Lantern Atlas - Main Game Controller & Renderer
 * Classic script version consuming window.MazeEngine
 */
(function(window) {
    const { seededRandom, generateMaze, braidMaze, findPath, placeKeys, cellKey } = window.MazeEngine;

    const LEVELS = [
        { id: 1, cols: 21, rows: 15, keysCount: 2, parMoves: 65, parTime: 45 },
        { id: 2, cols: 25, rows: 17, keysCount: 3, parMoves: 120, parTime: 90 },
        { id: 3, cols: 29, rows: 19, keysCount: 3, parMoves: 180, parTime: 135 }
    ];

    let state = {
        seed: 20261212,
        rng: null,
        levelIdx: 0,
        maze: null,
        player: { x: 1, y: 1 },
        exit: { x: 1, y: 1 },
        keys: [],
        explored: new Set(),
        totalCells: 0,
        timeSec: 0,
        moves: 0,
        hints: 0,
        timer: null,
        started: false,
        gameOver: false,
        autoTimer: null,
        hintPath: null,
        staged: null
    };

    let dom = {};

    function cacheDom() {
        ['hudLevel', 'hudTime', 'hudMoves', 'hudKeys', 'hudMap', 'hudSeed', 'objective', 'mazeCanvas', 'minimapCanvas', 'banner', 'overlay', 'overlayTitle', 'overlayBody'].forEach(id => {
            dom[id] = document.getElementById(id);
        });
    }

    function init() {
        cacheDom();
        const params = new URLSearchParams(window.location.search);
        const seedP = params.get('seed');
        const shotP = params.get('shot');

        if (seedP) {
            const parsed = parseInt(seedP, 10);
            if (!isNaN(parsed)) state.seed = parsed;
        }
        dom.hudSeed.textContent = state.seed;

        resizeCanvases();
        window.addEventListener('resize', () => { resizeCanvases(); render(); });

        if (shotP) {
            state.staged = shotP;
            stageScreenshotState(shotP);
            return;
        }

        startLevel(0);
        setupListeners();
    }

    function resizeCanvases() {
        if (!dom.mazeCanvas || !dom.mazeCanvas.parentElement) return;
        const parent = dom.mazeCanvas.parentElement;
        dom.mazeCanvas.width = parent.clientWidth || 900;
        dom.mazeCanvas.height = parent.clientHeight || 580;
        dom.minimapCanvas.width = 300;
        dom.minimapCanvas.height = 150;
    }

    function startLevel(idx) {
        if (idx >= LEVELS.length) {
            showEndGame();
            return;
        }
        state.levelIdx = idx;
        const cfg = LEVELS[idx];
        state.rng = seededRandom(state.seed + idx * 7919);
        state.maze = generateMaze(cfg.cols, cfg.rows, state.rng);
        braidMaze(state.maze, state.rng, Math.floor(cfg.cols * 0.25));

        state.player = { x: 1, y: cfg.rows - 2 };
        state.exit = { x: cfg.cols - 2, y: 1 };
        state.keys = placeKeys(state.maze, state.player, state.exit, cfg.keysCount, state.rng);
        state.explored = new Set();
        state.totalCells = cfg.cols * cfg.rows;
        state.hintPath = null;

        if (idx === 0 && !state.started) {
            state.moves = 0;
            state.hints = 0;
            startTimer();
        }

        revealAroundPlayer();
        updateHud();
        render();
    }

    function startTimer() {
        if (state.timer) clearInterval(state.timer);
        state.started = true;
        state.timeSec = 0;
        state.timer = setInterval(() => {
            if (!state.gameOver) {
                state.timeSec++;
                dom.hudTime.textContent = formatTime(state.timeSec);
            }
        }, 1000);
    }

    function formatTime(sec) {
        const m = Math.floor(sec / 60);
        const s = sec % 60;
        return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }

    function movePlayer(dx, dy) {
        if (state.gameOver || state.staged) return;
        const c = state.maze[state.player.y][state.player.x];
        let ok = false;
        if (dx === 0 && dy === -1 && !c.walls.n) ok = true;
        if (dx === 1 && dy === 0 && !c.walls.e) ok = true;
        if (dx === 0 && dy === 1 && !c.walls.s) ok = true;
        if (dx === -1 && dy === 0 && !c.walls.w) ok = true;

        if (ok) {
            state.player.x += dx;
            state.player.y += dy;
            state.moves++;
            state.hintPath = null;
            revealAroundPlayer();
            checkKeys();
            checkExit();
            updateHud();
            render();
        }
    }

    function revealAroundPlayer() {
        const px = state.player.x;
        const py = state.player.y;
        const rad = 1.7;
        for (let y = Math.max(0, py - 2); y <= Math.min(state.maze.length - 1, py + 2); y++) {
            for (let x = Math.max(0, px - 2); x <= Math.min(state.maze[0].length - 1, px + 2); x++) {
                if (Math.hypot(x - px, y - py) <= rad) {
                    state.explored.add(cellKey(x, y));
                }
            }
        }
    }

    function checkKeys() {
        state.keys.forEach(k => {
            if (!k.collected && k.x === state.player.x && k.y === state.player.y) {
                k.collected = true;
            }
        });
    }

    function checkExit() {
        const all = state.keys.every(k => k.collected);
        if (all && state.player.x === state.exit.x && state.player.y === state.exit.y) {
            if (state.levelIdx < LEVELS.length - 1) {
                showBanner("Sector Charted! Advancing...");
                setTimeout(() => {
                    hideBanner();
                    startLevel(state.levelIdx + 1);
                }, 1200);
            } else {
                state.gameOver = true;
                clearInterval(state.timer);
                showEndGame();
            }
        }
    }

    function showBanner(text) {
        if (!dom.banner) return;
        dom.banner.textContent = text;
        dom.banner.style.display = 'block';
    }

    function hideBanner() {
        if (dom.banner) dom.banner.style.display = 'none';
    }

    function updateHud() {
        const cfg = LEVELS[state.levelIdx];
        dom.hudLevel.textContent = `${state.levelIdx + 1}/${LEVELS.length}`;
        dom.hudMoves.textContent = state.moves;
        dom.hudTime.textContent = formatTime(state.timeSec);
        const col = state.keys.filter(k => k.collected).length;
        dom.hudKeys.textContent = `${col}/${cfg.keysCount}`;
        const pct = Math.round((state.explored.size / state.totalCells) * 100);
        dom.hudMap.textContent = `${pct}%`;

        if (state.keys.every(k => k.collected)) {
            dom.objective.innerHTML = `<span style="color:#34d399;font-weight:800;">Gate Open!</span> Proceed to the Star Gate.`;
            dom.hudKeys.style.color = '#34d399';
        } else {
            const rem = cfg.keysCount - col;
            dom.objective.innerHTML = `Collect remaining <b>${rem}</b> brass key${rem > 1 ? 's' : ''} to unlock Star Gate.`;
            dom.hudKeys.style.color = '#fbbf24';
        }
    }

    function gradeRun() {
        const tPar = LEVELS.reduce((a, l) => a + l.parTime, 0);
        const mPar = LEVELS.reduce((a, l) => a + l.parMoves, 0);
        let pts = 100;
        if (state.moves > mPar) pts -= (state.moves - mPar) * 0.15;
        if (state.timeSec > tPar) pts -= (state.timeSec - tPar) * 0.1;
        pts -= state.hints * 10;
        if (pts >= 85) return { grade: 'S', title: 'Master Cartographer' };
        if (pts >= 70) return { grade: 'A', title: 'Seasoned Explorer' };
        if (pts >= 55) return { grade: 'B', title: 'Capable Navigator' };
        return { grade: 'C', title: 'Novice Wanderer' };
    }

    function showEndGame() {
        clearInterval(state.timer);
        const { grade, title } = gradeRun();
        dom.overlayTitle.textContent = "EXPEDITION COMPLETE";
        dom.overlayBody.innerHTML = `
            <div style="font-size:42px;font-weight:900;color:#fbbf24;margin:8px 0;text-shadow:0 0 15px rgba(251,191,36,0.4)">Grade: ${grade}</div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;text-align:left;background:#090d16;padding:12px;border-radius:6px;margin:12px 0;">
                <div><span style="font-size:10px;color:#94a3b8">TIME</span><br><b>${formatTime(state.timeSec)}</b></div>
                <div><span style="font-size:10px;color:#94a3b8">MOVES</span><br><b>${state.moves}</b></div>
                <div><span style="font-size:10px;color:#94a3b8">HINTS</span><br><b>${state.hints}</b></div>
                <div><span style="font-size:10px;color:#94a3b8">TITLE</span><br><b>${title}</b></div>
            </div>
        `;
        dom.overlay.style.display = 'flex';
    }

    function render() {
        if (!state.maze) return;
        renderMaze();
        renderMinimap();
    }

    function renderMaze() {
        const c = dom.mazeCanvas;
        const ctx = c.getContext('2d');
        const cols = state.maze[0].length;
        const rows = state.maze.length;
        const cw = c.width / cols;
        const ch = c.height / rows;

        ctx.clearRect(0, 0, c.width, c.height);

        for (let y = 0; y < rows; y++) {
            for (let x = 0; x < cols; x++) {
                const cell = state.maze[y][x];
                const exp = state.explored.has(cellKey(x, y));
                const lit = Math.hypot(x - state.player.x, y - state.player.y) <= 3;

                ctx.fillStyle = lit ? '#f4ecd8' : (exp ? '#c9bfae' : '#1a2440');
                ctx.fillRect(x * cw, y * ch, cw + 0.5, ch + 0.5);

                ctx.lineWidth = Math.max(2, Math.min(cw, ch) * 0.16);
                ctx.strokeStyle = exp || lit ? '#1e293b' : '#46587e';

                if (cell.walls.n) { ctx.beginPath(); ctx.moveTo(x * cw, y * ch); ctx.lineTo((x + 1) * cw, y * ch); ctx.stroke(); }
                if (cell.walls.e) { ctx.beginPath(); ctx.moveTo((x + 1) * cw, y * ch); ctx.lineTo((x + 1) * cw, (y + 1) * ch); ctx.stroke(); }
                if (cell.walls.s) { ctx.beginPath(); ctx.moveTo(x * cw, (y + 1) * ch); ctx.lineTo((x + 1) * cw, (y + 1) * ch); ctx.stroke(); }
                if (cell.walls.w) { ctx.beginPath(); ctx.moveTo(x * cw, y * ch); ctx.lineTo(x * cw, (y + 1) * ch); ctx.stroke(); }
            }
        }

        // Exit Gate
        const ex = state.exit.x;
        const ey = state.exit.y;
        const open = state.keys.every(k => k.collected);
        const gx = ex * cw;
        const gy = ey * ch;
        ctx.fillStyle = open ? '#10b981' : '#d97706';
        ctx.fillRect(gx + cw * 0.12, gy + ch * 0.12, cw * 0.76, ch * 0.76);
        ctx.shadowColor = open ? '#34d399' : '#f59e0b';
        ctx.shadowBlur = 10;
        ctx.fillStyle = '#ffffff';
        ctx.font = `bold ${Math.max(10, cw * 0.35)}px system-ui`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(open ? 'OPEN' : 'EXIT', gx + cw / 2, gy + ch / 2);
        ctx.shadowBlur = 0;

        // Keys
        state.keys.forEach(k => {
            if (!k.collected) {
                const kx = k.x * cw + cw / 2;
                const ky = k.y * ch + ch / 2;
                ctx.shadowColor = '#fbbf24';
                ctx.shadowBlur = 8;
                ctx.fillStyle = '#fbbf24';
                ctx.beginPath();
                ctx.arc(kx, ky, cw * 0.26, 0, Math.PI * 2);
                ctx.fill();
                ctx.shadowBlur = 0;
            }
        });

        // Hint Path
        if (state.hintPath && state.hintPath.length > 0) {
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 4;
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            state.hintPath.forEach((pt, i) => {
                const px = pt.x * cw + cw / 2;
                const py = pt.y * ch + ch / 2;
                if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
            });
            ctx.stroke();
            ctx.setLineDash([]);
        }

        // Player
        const px = state.player.x * cw + cw / 2;
        const py = state.player.y * ch + ch / 2;
        const grad = ctx.createRadialGradient(px, py, 2, px, py, cw * 2.2);
        grad.addColorStop(0, 'rgba(251, 191, 36, 0.45)');
        grad.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px, py, cw * 2.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(px, py, cw * 0.34, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2;
        ctx.stroke();
    }

    function renderMinimap() {
        const mc = dom.minimapCanvas;
        const mctx = mc.getContext('2d');
        const cols = state.maze[0].length;
        const rows = state.maze.length;
        const mw = mc.width;
        const mh = mc.height;
        const cw = mw / cols;
        const ch = mh / rows;

        mctx.clearRect(0, 0, mw, mh);
        mctx.fillStyle = '#090d16';
        mctx.fillRect(0, 0, mw, mh);

        state.explored.forEach(keyStr => {
            const [x, y] = keyStr.split(',').map(Number);
            const cell = state.maze[y][x];
            mctx.fillStyle = '#e8d9ae';
            mctx.fillRect(x * cw, y * ch, cw + 0.5, ch + 0.5);

            mctx.strokeStyle = '#1e293b';
            mctx.lineWidth = 1;
            if (cell.walls.n) { mctx.beginPath(); mctx.moveTo(x * cw, y * ch); mctx.lineTo((x + 1) * cw, y * ch); mctx.stroke(); }
            if (cell.walls.e) { mctx.beginPath(); mctx.moveTo((x + 1) * cw, y * ch); mctx.lineTo((x + 1) * cw, (y + 1) * ch); mctx.stroke(); }
            if (cell.walls.s) { mctx.beginPath(); mctx.moveTo(x * cw, (y + 1) * ch); mctx.lineTo((x + 1) * cw, (y + 1) * ch); mctx.stroke(); }
            if (cell.walls.w) { mctx.beginPath(); mctx.moveTo(x * cw, y * ch); mctx.lineTo(x * cw, (y + 1) * ch); mctx.stroke(); }
        });

        state.keys.forEach(k => {
            if (!k.collected && state.explored.has(cellKey(k.x, k.y))) {
                mctx.fillStyle = '#fbbf24';
                mctx.fillRect(k.x * cw + cw * 0.2, k.y * ch + ch * 0.2, cw * 0.6, ch * 0.6);
            }
        });

        // Always draw the exit beacon square (amber locked / emerald open) even if unexplored
        mctx.fillStyle = state.keys.every(k => k.collected) ? '#10b981' : '#d97706';
        mctx.fillRect(state.exit.x * cw, state.exit.y * ch, cw, ch);

        mctx.fillStyle = '#38bdf8';
        mctx.beginPath();
        mctx.arc(state.player.x * cw + cw / 2, state.player.y * ch + ch / 2, Math.max(2, cw * 0.45), 0, Math.PI * 2);
        mctx.fill();
    }

    function setupListeners() {
        window.addEventListener('keydown', (e) => {
            if (state.gameOver || state.staged) return;
            if (['ArrowUp', 'w', 'W'].includes(e.key)) movePlayer(0, -1);
            if (['ArrowRight', 'd', 'D'].includes(e.key)) movePlayer(1, 0);
            if (['ArrowDown', 's', 'S'].includes(e.key)) movePlayer(0, 1);
            if (['ArrowLeft', 'a', 'A'].includes(e.key)) movePlayer(-1, 0);

            if (['r', 'R'].includes(e.key)) startLevel(state.levelIdx);
            if (['n', 'N'].includes(e.key)) {
                state.seed = Math.floor(Math.random() * 900000) + 100000;
                dom.hudSeed.textContent = state.seed;
                startLevel(0);
            }
            if (['h', 'H'].includes(e.key)) triggerHint();
        });

        dom.mazeCanvas.addEventListener('click', (e) => {
            if (state.gameOver || state.staged) return;
            const rect = dom.mazeCanvas.getBoundingClientRect();
            const cols = state.maze[0].length;
            const rows = state.maze.length;
            const tx = Math.floor((e.clientX - rect.left) / (dom.mazeCanvas.width / cols));
            const ty = Math.floor((e.clientY - rect.top) / (dom.mazeCanvas.height / rows));
            if (tx >= 0 && tx < cols && ty >= 0 && ty < rows) {
                const path = findPath(state.maze, state.maze[state.player.y][state.player.x], state.maze[ty][tx]);
                if (path && path.length > 1) walkPath(path.slice(1));
            }
        });
    }

    function triggerHint() {
        state.hints++;
        const uncol = state.keys.filter(k => !k.collected);
        let target = uncol.length > 0 ? state.maze[uncol[0].y][uncol[0].x] : state.maze[state.exit.y][state.exit.x];
        state.hintPath = findPath(state.maze, state.maze[state.player.y][state.player.x], target);
        render();
    }

    function walkPath(queue) {
        if (state.autoTimer) clearInterval(state.autoTimer);
        state.autoTimer = setInterval(() => {
            if (queue.length === 0 || state.gameOver) { clearInterval(state.autoTimer); return; }
            const next = queue.shift();
            movePlayer(next.x - state.player.x, next.y - state.player.y);
        }, 100);
    }

    function walkRoute(targetNode) {
        const path = findPath(state.maze, state.maze[state.player.y][state.player.x], targetNode);
        if (path && path.length > 1) {
            for (let i = 1; i < path.length; i++) {
                state.player.x = path[i].x;
                state.player.y = path[i].y;
                revealAroundPlayer();
                checkKeys();
            }
        }
    }

    function stageScreenshotState(shot) {
        if (shot === 'start') {
            state.levelIdx = 0;
            const cfg = LEVELS[0];
            state.rng = seededRandom(state.seed);
            state.maze = generateMaze(cfg.cols, cfg.rows, state.rng);
            braidMaze(state.maze, state.rng, Math.floor(cfg.cols * 0.25));
            state.exit = { x: cfg.cols - 2, y: 1 };
            state.keys = placeKeys(state.maze, { x: 1, y: cfg.rows - 2 }, state.exit, cfg.keysCount, state.rng);
            state.totalCells = cfg.cols * cfg.rows;
            state.player = { x: 1, y: cfg.rows - 2 };
            revealAroundPlayer();
            state.timeSec = 0;
            state.moves = 0;
            updateHud();
            render();
            return;
        }

        if (shot === 'end') {
            state.levelIdx = 2;
            const cfg = LEVELS[2];
            state.rng = seededRandom(state.seed + 2 * 7919);
            state.maze = generateMaze(cfg.cols, cfg.rows, state.rng);
            braidMaze(state.maze, state.rng, Math.floor(cfg.cols * 0.25));
            state.exit = { x: cfg.cols - 2, y: 1 };
            state.keys = placeKeys(state.maze, { x: 1, y: cfg.rows - 2 }, state.exit, cfg.keysCount, state.rng);
            state.keys.forEach(k => k.collected = true);
            state.totalCells = cfg.cols * cfg.rows;
            state.player = { x: cfg.cols - 2, y: cfg.rows - 1 };
            walkRoute(state.maze[state.exit.y][state.exit.x]);
            state.explored = new Set();
            for (let y = 0; y < cfg.rows; y++) {
                for (let x = 0; x < cfg.cols; x++) {
                    state.explored.add(cellKey(x, y));
                }
            }
            state.timeSec = 222;
            state.moves = 214;
            updateHud();
            render();
            showEndGame();
            return;
        }

        // cover and keys use level 2
        state.levelIdx = 1;
        const cfg = LEVELS[1];
        state.rng = seededRandom(state.seed + 1 * 7919);
        state.maze = generateMaze(cfg.cols, cfg.rows, state.rng);
        braidMaze(state.maze, state.rng, Math.floor(cfg.cols * 0.25));
        state.exit = { x: cfg.cols - 2, y: 1 };
        state.keys = placeKeys(state.maze, { x: 1, y: cfg.rows - 2 }, state.exit, cfg.keysCount, state.rng);
        state.totalCells = cfg.cols * cfg.rows;
        state.player = { x: 1, y: cfg.rows - 2 };
        revealAroundPlayer();

        if (shot === 'cover') {
            if (state.keys.length > 0) {
                walkRoute(state.maze[state.keys[0].y][state.keys[0].x]);
            }
            if (state.keys.length > 1) {
                walkRoute(state.maze[state.keys[1].y][state.keys[1].x]);
            }
            if (state.keys.length > 2) {
                const p3 = findPath(state.maze, state.maze[state.player.y][state.player.x], state.maze[state.keys[2].y][state.keys[2].x]);
                if (p3 && p3.length > 1) {
                    const cutIdx = Math.floor(p3.length * 0.4);
                    for (let i = 1; i <= cutIdx; i++) {
                        state.player.x = p3[i].x;
                        state.player.y = p3[i].y;
                        revealAroundPlayer();
                        checkKeys();
                    }
                }
            }
            state.timeSec = 84;
            state.moves = 87;
        } else if (shot === 'keys') {
            state.keys.forEach(k => {
                walkRoute(state.maze[k.y][k.x]);
            });
            const pExit = findPath(state.maze, state.maze[state.player.y][state.player.x], state.maze[state.exit.y][state.exit.x]);
            if (pExit && pExit.length > 2) {
                for (let i = 1; i < pExit.length - 2; i++) {
                    state.player.x = pExit[i].x;
                    state.player.y = pExit[i].y;
                    revealAroundPlayer();
                    checkKeys();
                }
            }
            state.timeSec = 127;
            state.moves = 143;
        }

        updateHud();
        render();
        dom.hudTime.textContent = formatTime(state.timeSec);
        dom.hudMoves.textContent = state.moves;
    }

    window.addEventListener('DOMContentLoaded', init);
})(window);
