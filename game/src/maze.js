/**
 * Lantern Atlas - Maze Engine (Classic script / window.MazeEngine)
 */
(function(window) {
    function seededRandom(seed) {
        let s = seed >>> 0;
        return function() {
            s = (s + 0x6D2B79F5) | 0;
            let t = Math.imul(s ^ (s >>> 15), 1 | s);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function generateMaze(cols, rows, rng) {
        const grid = [];
        for (let y = 0; y < rows; y++) {
            const row = [];
            for (let x = 0; x < cols; x++) {
                row.push({ x, y, walls: { n: true, e: true, s: true, w: true }, visited: false });
            }
            grid.push(row);
        }

        const stack = [];
        const start = grid[rows - 2][1];
        start.visited = true;
        stack.push(start);

        while (stack.length > 0) {
            const curr = stack[stack.length - 1];
            const neighbors = [];
            const dirs = [
                { dx: 0, dy: -2, dir: 'n', ox: 0, oy: -1 },
                { dx: 2, dy: 0, dir: 'e', ox: 1, oy: 0 },
                { dx: 0, dy: 2, dir: 's', ox: 0, oy: 1 },
                { dx: -2, dy: 0, dir: 'w', ox: -1, oy: 0 }
            ];

            for (const d of dirs) {
                const nx = curr.x + d.dx;
                const ny = curr.y + d.dy;
                if (nx > 0 && nx < cols - 1 && ny > 0 && ny < rows - 1) {
                    const nCell = grid[ny][nx];
                    if (!nCell.visited) {
                        neighbors.push({ nCell, dir: d.dir, ox: curr.x + d.ox, oy: curr.y + d.oy });
                    }
                }
            }

            if (neighbors.length === 0) {
                stack.pop();
            } else {
                const chosen = neighbors[Math.floor(rng() * neighbors.length)];
                const wallCell = grid[chosen.oy][chosen.ox];
                wallCell.visited = true;
                chosen.nCell.visited = true;

                if (chosen.dir === 'n') { curr.walls.n = false; wallCell.walls.n = false; wallCell.walls.s = false; chosen.nCell.walls.s = false; }
                if (chosen.dir === 'e') { curr.walls.e = false; wallCell.walls.e = false; wallCell.walls.w = false; chosen.nCell.walls.w = false; }
                if (chosen.dir === 's') { curr.walls.s = false; wallCell.walls.s = false; wallCell.walls.n = false; chosen.nCell.walls.n = false; }
                if (chosen.dir === 'w') { curr.walls.w = false; wallCell.walls.w = false; wallCell.walls.e = false; chosen.nCell.walls.e = false; }

                stack.push(chosen.nCell);
            }
        }
        return grid;
    }

    function braidMaze(maze, rng, count) {
        const rows = maze.length;
        const cols = maze[0].length;
        let removed = 0;
        for (let y = 1; y < rows - 1 && removed < count; y++) {
            for (let x = 1; x < cols - 1 && removed < count; x++) {
                const cell = maze[y][x];
                let wCount = 0;
                if (cell.walls.n) wCount++;
                if (cell.walls.e) wCount++;
                if (cell.walls.s) wCount++;
                if (cell.walls.w) wCount++;

                if (wCount >= 3 && rng() < 0.7) {
                    const dirs = [];
                    if (cell.walls.n && y > 1) dirs.push('n');
                    if (cell.walls.e && x < cols - 2) dirs.push('e');
                    if (cell.walls.s && y < rows - 2) dirs.push('s');
                    if (cell.walls.w && x > 1) dirs.push('w');

                    if (dirs.length > 0) {
                        const d = dirs[Math.floor(rng() * dirs.length)];
                        if (d === 'n') { cell.walls.n = false; maze[y - 1][x].walls.s = false; }
                        if (d === 'e') { cell.walls.e = false; maze[y][x + 1].walls.w = false; }
                        if (d === 's') { cell.walls.s = false; maze[y + 1][x].walls.n = false; }
                        if (d === 'w') { cell.walls.w = false; maze[y][x - 1].walls.e = false; }
                        removed++;
                    }
                }
            }
        }
    }

    function findPath(maze, from, to) {
        if (!from || !to) return null;
        const startCell = maze[from.y] && maze[from.y][from.x] ? maze[from.y][from.x] : from;
        const targetCell = maze[to.y] && maze[to.y][to.x] ? maze[to.y][to.x] : to;
        
        if (startCell.x === targetCell.x && startCell.y === targetCell.y) return [startCell];
        const queue = [[startCell]];
        const visited = new Set([`${startCell.x},${startCell.y}`]);

        while (queue.length > 0) {
            const path = queue.shift();
            const curr = path[path.length - 1];
            if (curr.x === targetCell.x && curr.y === targetCell.y) return path;

            const neighbors = [];
            const { x, y } = curr;
            if (!curr.walls.n && y > 0) neighbors.push(maze[y - 1][x]);
            if (!curr.walls.e && x < maze[0].length - 1) neighbors.push(maze[y][x + 1]);
            if (!curr.walls.s && y < maze.length - 1) neighbors.push(maze[y + 1][x]);
            if (!curr.walls.w && x > 0) neighbors.push(maze[y][x - 1]);

            for (const n of neighbors) {
                const key = `${n.x},${n.y}`;
                if (!visited.has(key)) {
                    visited.add(key);
                    queue.push([...path, n]);
                }
            }
        }
        return null;
    }

    function placeKeys(maze, start, exit, count, rng) {
        const rows = maze.length;
        const cols = maze[0].length;
        const cands = [];
        for (let y = 1; y < rows - 1; y++) {
            for (let x = 1; x < cols - 1; x++) {
                if ((x === start.x && y === start.y) || (x === exit.x && y === exit.y)) continue;
                const p = findPath(maze, start, maze[y][x]);
                if (p && p.length > 4) cands.push({ x, y, dist: p.length });
            }
        }
        cands.sort((a, b) => b.dist - a.dist);
        const keys = [];
        const step = Math.max(1, Math.floor(cands.length / (count + 1)));
        for (let i = 0; i < count && cands.length > 0; i++) {
            const idx = Math.min(i * step, cands.length - 1);
            const chosen = cands.splice(idx, 1)[0];
            if (chosen) keys.push({ x: chosen.x, y: chosen.y, collected: false });
        }
        while (keys.length < count) {
            const rx = Math.floor(rng() * (cols - 2)) + 1;
            const ry = Math.floor(rng() * (rows - 2)) + 1;
            if (!keys.some(k => k.x === rx && k.y === ry)) keys.push({ x: rx, y: ry, collected: false });
        }
        return keys;
    }

    function cellKey(x, y) { 
        if (typeof x === 'object' && x !== null) {
            return `${x.x},${x.y}`;
        }
        return `${x},${y}`; 
    }

    window.MazeEngine = { seededRandom, generateMaze, braidMaze, findPath, placeKeys, cellKey };
})(window);
