const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = 3000;

app.use(express.static("public"));

const MAP_WIDTH = 2000;
const MAP_HEIGHT = 1200;

const players = {};
const bullets = [];

// Buildings / walls
const obstacles = [
    { x: 250, y: 180, width: 300, height: 80 },
    { x: 750, y: 120, width: 100, height: 300 },
    { x: 1100, y: 250, width: 350, height: 80 },
    { x: 400, y: 500, width: 100, height: 300 },
    { x: 850, y: 600, width: 350, height: 80 },
    { x: 1450, y: 600, width: 100, height: 300 },
    { x: 1500, y: 150, width: 250, height: 80 }
];

function isInsideObstacle(x, y, radius = 20) {
    for (const wall of obstacles) {
        if (
            x + radius > wall.x &&
            x - radius < wall.x + wall.width &&
            y + radius > wall.y &&
            y - radius < wall.y + wall.height
        ) {
            return true;
        }
    }

    return false;
}

function randomPosition() {
    for (let i = 0; i < 100; i++) {
        const x = 80 + Math.random() * (MAP_WIDTH - 160);
        const y = 80 + Math.random() * (MAP_HEIGHT - 160);

        if (!isInsideObstacle(x, y, 25)) {
            return { x, y };
        }
    }

    return {
        x: 100,
        y: 100
    };
}

function createPlayer(id) {
    const position = randomPosition();

    return {
        id,
        name: "Player",
        x: position.x,
        y: position.y,
        angle: 0,

        health: 100,
        maxHealth: 100,

        kills: 0,
        deaths: 0,

        alive: true,

        ammo: 30,
        maxAmmo: 30,

        reloading: false,
        lastShot: 0
    };
}

function respawnPlayer(player) {
    const position = randomPosition();

    player.x = position.x;
    player.y = position.y;

    player.health = 100;
    player.ammo = 30;

    player.alive = true;
    player.reloading = false;
}

function movePlayer(player, dx, dy) {
    const newX = player.x + dx;
    const newY = player.y + dy;

    if (
        newX > 25 &&
        newX < MAP_WIDTH - 25 &&
        !isInsideObstacle(newX, player.y)
    ) {
        player.x = newX;
    }

    if (
        newY > 25 &&
        newY < MAP_HEIGHT - 25 &&
        !isInsideObstacle(player.x, newY)
    ) {
        player.y = newY;
    }
}

io.on("connection", (socket) => {
    console.log("Player connected:", socket.id);

    players[socket.id] = createPlayer(socket.id);

    socket.emit("init", {
        id: socket.id,

        map: {
            width: MAP_WIDTH,
            height: MAP_HEIGHT
        },

        obstacles
    });

    socket.on("setName", (name) => {
        const player = players[socket.id];

        if (!player) return;

        name = String(name)
            .trim()
            .substring(0, 16);

        if (name.length > 0) {
            player.name = name;
        }
    });

    socket.on("move", (data) => {
        const player = players[socket.id];

        if (!player || !player.alive || player.reloading) {
            return;
        }

        const speed = 5;

        let dx = 0;
        let dy = 0;

        if (data.up) dy -= speed;
        if (data.down) dy += speed;
        if (data.left) dx -= speed;
        if (data.right) dx += speed;

        if (dx !== 0 && dy !== 0) {
            dx *= 0.707;
            dy *= 0.707;
        }

        movePlayer(player, dx, dy);

        if (typeof data.angle === "number") {
            player.angle = data.angle;
        }
    });

    socket.on("reload", () => {
        const player = players[socket.id];

        if (!player || !player.alive) return;
        if (player.reloading) return;
        if (player.ammo >= player.maxAmmo) return;

        player.reloading = true;

        setTimeout(() => {
            if (!players[socket.id]) return;

            player.ammo = player.maxAmmo;
            player.reloading = false;
        }, 1200);
    });

    socket.on("shoot", (data) => {
        const shooter = players[socket.id];

        if (!shooter || !shooter.alive) return;
        if (shooter.reloading) return;
        if (shooter.ammo <= 0) return;

        const now = Date.now();

        if (now - shooter.lastShot < 150) {
            return;
        }

        shooter.lastShot = now;
        shooter.ammo--;

        const angle = data.angle;

        const bullet = {
            id: Math.random().toString(36).substring(2),

            owner: socket.id,

            x: shooter.x,
            y: shooter.y,

            vx: Math.cos(angle) * 20,
            vy: Math.sin(angle) * 20,

            damage: 25,

            life: 80
        };

        bullets.push(bullet);

        io.emit("bullet", bullet);
    });

    socket.on("disconnect", () => {
        console.log("Player disconnected:", socket.id);

        delete players[socket.id];
    });
});

setInterval(() => {
    for (let i = bullets.length - 1; i >= 0; i--) {
        const bullet = bullets[i];

        bullet.x += bullet.vx;
        bullet.y += bullet.vy;

        bullet.life--;

        let removeBullet = false;

        // Map boundary
        if (
            bullet.x < 0 ||
            bullet.x > MAP_WIDTH ||
            bullet.y < 0 ||
            bullet.y > MAP_HEIGHT ||
            bullet.life <= 0
        ) {
            removeBullet = true;
        }

        // Wall collision
        if (!removeBullet && isInsideObstacle(bullet.x, bullet.y, 3)) {
            removeBullet = true;
        }

        // Player collision
        if (!removeBullet) {
            for (const id in players) {
                const player = players[id];

                if (!player.alive) continue;
                if (id === bullet.owner) continue;

                const dx = player.x - bullet.x;
                const dy = player.y - bullet.y;

                const distance = Math.sqrt(
                    dx * dx + dy * dy
                );

                if (distance < 25) {
                    player.health -= bullet.damage;

                    removeBullet = true;

                    if (player.health <= 0) {
                        player.health = 0;
                        player.alive = false;

                        player.deaths++;

                        const shooter = players[bullet.owner];

                        if (shooter) {
                            shooter.kills++;
                        }

                        setTimeout(() => {
                            if (players[id]) {
                                respawnPlayer(players[id]);
                            }
                        }, 2000);
                    }

                    break;
                }
            }
        }

        if (removeBullet) {
            bullets.splice(i, 1);
        }
    }
}, 1000 / 60);

setInterval(() => {
    io.emit("state", players);
}, 1000 / 30);

server.listen(PORT, () => {
    console.log(`Game running at http://localhost:${PORT}`);
});