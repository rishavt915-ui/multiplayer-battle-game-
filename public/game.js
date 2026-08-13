const socket = io("https://multiplayer-battle-game.onrender.com");

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const menu = document.getElementById("menu");
const playButton = document.getElementById("playButton");
const nameInput = document.getElementById("nameInput");

const hud = document.getElementById("hud");

const healthValue = document.getElementById("healthValue");
const ammoValue = document.getElementById("ammoValue");
const maxAmmoValue = document.getElementById("maxAmmoValue");
const killsValue = document.getElementById("killsValue");
const deathsValue = document.getElementById("deathsValue");
const playersValue = document.getElementById("playersValue");

const reloadMessage = document.getElementById("reloadMessage");
const deathScreen = document.getElementById("deathScreen");

const leaderboard = document.getElementById("leaderboard");
const leaderboardList = document.getElementById("leaderboardList");

let myId = null;

let mapWidth = 2000;
let mapHeight = 1200;

let obstacles = [];

let players = {};
let bullets = [];

let gameStarted = false;

let keys = {
    w: false,
    a: false,
    s: false,
    d: false
};

let mouse = {
    x: 0,
    y: 0,
    down: false
};

let camera = {
    x: 0,
    y: 0
};

let lastShot = 0;

function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
}

window.addEventListener("resize", resizeCanvas);

resizeCanvas();


// =========================
// SERVER INIT
// =========================

socket.on("init", (data) => {
    myId = data.id;

    mapWidth = data.map.width;
    mapHeight = data.map.height;

    obstacles = data.obstacles || [];
});


// =========================
// PLAYER STATE
// =========================

socket.on("state", (data) => {
    players = data;

    if (!players[myId]) return;

    const me = players[myId];

    healthValue.textContent = me.health;
    ammoValue.textContent = me.ammo;
    maxAmmoValue.textContent = me.maxAmmo;

    killsValue.textContent = me.kills;
    deathsValue.textContent = me.deaths;

    playersValue.textContent =
        Object.keys(players).length;

    if (me.reloading) {
        reloadMessage.style.display = "block";
    } else {
        reloadMessage.style.display = "none";
    }

    if (!me.alive) {
        deathScreen.style.display = "block";
    } else {
        deathScreen.style.display = "none";
    }

    updateLeaderboard();
});


// =========================
// BULLETS
// =========================

socket.on("bullet", (bullet) => {
    bullets.push({
        ...bullet,
        localLife: bullet.life
    });
});


// =========================
// PLAY BUTTON
// =========================

playButton.addEventListener("click", startGame);

nameInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
        startGame();
    }
});

function startGame() {

    const name = nameInput.value.trim();

    if (!name) {
        alert("Enter your name first!");
        return;
    }

    socket.emit("setName", name);

    menu.style.display = "none";

    hud.style.display = "block";

    leaderboard.style.display = "block";

    gameStarted = true;
}


// =========================
// KEYBOARD
// =========================

window.addEventListener("keydown", (event) => {

    const key = event.key.toLowerCase();

    if (key === "w") keys.w = true;
    if (key === "a") keys.a = true;
    if (key === "s") keys.s = true;
    if (key === "d") keys.d = true;

    if (key === "r") {

        if (gameStarted) {
            socket.emit("reload");
        }
    }
});

window.addEventListener("keyup", (event) => {

    const key = event.key.toLowerCase();

    if (key === "w") keys.w = false;
    if (key === "a") keys.a = false;
    if (key === "s") keys.s = false;
    if (key === "d") keys.d = false;
});


// =========================
// MOUSE
// =========================

canvas.addEventListener("mousemove", (event) => {

    mouse.x = event.clientX;
    mouse.y = event.clientY;
});

canvas.addEventListener("mousedown", (event) => {

    if (event.button === 0) {
        mouse.down = true;
    }
});

canvas.addEventListener("mouseup", (event) => {

    if (event.button === 0) {
        mouse.down = false;
    }
});


// =========================
// MOVEMENT
// =========================

function sendMovement() {

    if (!gameStarted) return;

    if (!players[myId]) return;

    const me = players[myId];

    if (!me.alive) return;

    const worldMouseX =
        mouse.x + camera.x;

    const worldMouseY =
        mouse.y + camera.y;

    const angle = Math.atan2(
        worldMouseY - me.y,
        worldMouseX - me.x
    );

    socket.emit("move", {

        up: keys.w,

        down: keys.s,

        left: keys.a,

        right: keys.d,

        angle: angle
    });
}

setInterval(sendMovement, 1000 / 60);


// =========================
// SHOOTING
// =========================

function shooting() {

    if (!gameStarted) return;

    if (!mouse.down) return;

    if (!players[myId]) return;

    const me = players[myId];

    if (!me.alive) return;

    if (me.reloading) return;

    if (me.ammo <= 0) return;

    const now = Date.now();

    if (now - lastShot < 150) {
        return;
    }

    lastShot = now;

    const worldMouseX =
        mouse.x + camera.x;

    const worldMouseY =
        mouse.y + camera.y;

    const angle = Math.atan2(
        worldMouseY - me.y,
        worldMouseX - me.x
    );

    socket.emit("shoot", {
        angle: angle
    });
}

setInterval(shooting, 20);


// =========================
// CAMERA
// =========================

function updateCamera() {

    if (!players[myId]) return;

    const me = players[myId];

    camera.x =
        me.x - canvas.width / 2;

    camera.y =
        me.y - canvas.height / 2;

    camera.x = Math.max(
        0,
        Math.min(
            mapWidth - canvas.width,
            camera.x
        )
    );

    camera.y = Math.max(
        0,
        Math.min(
            mapHeight - canvas.height,
            camera.y
        )
    );
}


// =========================
// MAP
// =========================

function drawMap() {

    ctx.fillStyle = "#20252b";

    ctx.fillRect(
        0,
        0,
        canvas.width,
        canvas.height
    );

    const gridSize = 50;

    ctx.strokeStyle = "#30363d";

    ctx.lineWidth = 1;

    for (
        let x = -camera.x % gridSize;
        x < canvas.width;
        x += gridSize
    ) {

        ctx.beginPath();

        ctx.moveTo(x, 0);

        ctx.lineTo(
            x,
            canvas.height
        );

        ctx.stroke();
    }

    for (
        let y = -camera.y % gridSize;
        y < canvas.height;
        y += gridSize
    ) {

        ctx.beginPath();

        ctx.moveTo(0, y);

        ctx.lineTo(
            canvas.width,
            y
        );

        ctx.stroke();
    }

    // Map border

    ctx.strokeStyle = "#777";

    ctx.lineWidth = 5;

    ctx.strokeRect(
        -camera.x,
        -camera.y,
        mapWidth,
        mapHeight
    );

    // Buildings

    for (const wall of obstacles) {

        const x =
            wall.x - camera.x;

        const y =
            wall.y - camera.y;

        ctx.fillStyle = "#343a40";

        ctx.fillRect(
            x,
            y,
            wall.width,
            wall.height
        );

        ctx.strokeStyle = "#777";

        ctx.lineWidth = 3;

        ctx.strokeRect(
            x,
            y,
            wall.width,
            wall.height
        );
    }
}


// =========================
// PLAYERS
// =========================

function drawPlayer(player) {

    if (!player.alive) return;

    const x =
        player.x - camera.x;

    const y =
        player.y - camera.y;

    // Body

    ctx.beginPath();

    ctx.arc(
        x,
        y,
        20,
        0,
        Math.PI * 2
    );

    ctx.fillStyle =
        player.id === myId
            ? "#00aaff"
            : "#ff4444";

    ctx.fill();

    // Gun

    ctx.save();

    ctx.translate(x, y);

    ctx.rotate(player.angle);

    ctx.fillStyle = "#111";

    ctx.fillRect(
        5,
        -5,
        32,
        10
    );

    ctx.restore();

    // Name

    ctx.fillStyle = "white";

    ctx.font = "14px Arial";

    ctx.textAlign = "center";

    ctx.fillText(
        player.name,
        x,
        y - 32
    );

    // Health background

    ctx.fillStyle = "#222";

    ctx.fillRect(
        x - 25,
        y + 28,
        50,
        6
    );

    // Health

    ctx.fillStyle = "#20dd55";

    ctx.fillRect(
        x - 25,
        y + 28,
        50 * (player.health / 100),
        6
    );
}


// =========================
// BULLETS
// =========================

function drawBullets() {

    for (const bullet of bullets) {

        const x =
            bullet.x - camera.x;

        const y =
            bullet.y - camera.y;

        ctx.beginPath();

        ctx.arc(
            x,
            y,
            5,
            0,
            Math.PI * 2
        );

        ctx.fillStyle = "#ffe600";

        ctx.fill();
    }
}

function updateBullets() {

    for (
        let i = bullets.length - 1;
        i >= 0;
        i--
    ) {

        const bullet = bullets[i];

        bullet.x += bullet.vx;

        bullet.y += bullet.vy;

        bullet.localLife--;

        if (bullet.localLife <= 0) {

            bullets.splice(i, 1);
        }
    }
}


// =========================
// LEADERBOARD
// =========================

function updateLeaderboard() {

    const list =
        Object.values(players)
        .sort((a, b) => b.kills - a.kills);

    leaderboardList.innerHTML = "";

    list.forEach((player, index) => {

        const row =
            document.createElement("div");

        row.className =
            "leaderboard-row";

        row.innerHTML = `
            <span>
                ${index + 1}. ${escapeHTML(player.name)}
            </span>

            <strong>
                ${player.kills}
            </strong>
        `;

        leaderboardList.appendChild(row);
    });
}

function escapeHTML(text) {

    const div =
        document.createElement("div");

    div.textContent = text;

    return div.innerHTML;
}


// =========================
// GAME LOOP
// =========================

function gameLoop() {

    requestAnimationFrame(gameLoop);

    if (!gameStarted) return;

    updateCamera();

    updateBullets();

    drawMap();

    drawBullets();

    for (const id in players) {

        drawPlayer(players[id]);
    }

    // Crosshair

    ctx.strokeStyle = "white";

    ctx.lineWidth = 2;

    ctx.beginPath();

    ctx.moveTo(
        mouse.x - 8,
        mouse.y
    );

    ctx.lineTo(
        mouse.x + 8,
        mouse.y
    );

    ctx.moveTo(
        mouse.x,
        mouse.y - 8
    );

    ctx.lineTo(
        mouse.x,
        mouse.y + 8
    );

    ctx.stroke();
}

gameLoop();
