var NS = "http://www.w3.org/2000/svg";
var svg = document.getElementById("loopsvg");
var loop = document.getElementById("loop");
var layer = document.getElementById("particles");
var L = loop.getTotalLength();
var N = 50;

var state = { temp: 8, set: 4, room: 22, power: 1, flow: 1, on: true, door: false, paused: false, offset: 0, samples: [] };

var stops = [[0, [30, 120, 220]], [0.34, [120, 200, 240]], [0.5, [230, 60, 30]], [0.66, [230, 60, 30]], [0.84, [240, 160, 60]], [1, [30, 120, 220]]];

function colorAt(f) {
  for (var i = 1; i < stops.length; i++) {
    if (f <= stops[i][0]) {
      var a = stops[i - 1], b = stops[i];
      var k = (f - a[0]) / (b[0] - a[0]);
      var c = [0, 1, 2].map(function (j) { return Math.round(a[1][j] + (b[1][j] - a[1][j]) * k); });
      return "rgb(" + c.join(",") + ")";
    }
  }
}

var dots = [];
for (var i = 0; i < N; i++) {
  var c = document.createElementNS(NS, "circle");
  c.setAttribute("r", "5");
  layer.appendChild(c);
  dots.push(c);
}

var info = {
  evaporator: "evaporator: cold liquid boils inside the fridge and soaks up heat",
  compressor: "compressor: squeezes the gas so it gets hot",
  condenser: "condenser: hot gas gives its heat to the room and turns back into liquid",
  valve: "valve: pressure drops suddenly and the refrigerant gets very cold"
};

var parts = svg.querySelectorAll(".part");
for (var p = 0; p < parts.length; p++) {
  parts[p].addEventListener("click", function () {
    for (var q = 0; q < parts.length; q++) parts[q].classList.remove("on");
    this.classList.add("on");
    document.getElementById("info").textContent = info[this.getAttribute("data-part")];
  });
}

function bind(id, out, key) {
  var s = document.getElementById(id);
  s.addEventListener("input", function () {
    state[key] = +s.value;
    document.getElementById(out).textContent = s.value;
  });
}
bind("setpoint", "setout", "set");
bind("room", "roomout", "room");
bind("power", "powout", "power");
bind("flow", "flowout", "flow");

var doorBtn = document.getElementById("door");
doorBtn.addEventListener("click", function () {
  state.door = !state.door;
  doorBtn.textContent = state.door ? "close door" : "open door";
});

var pauseBtn = document.getElementById("pause");
pauseBtn.addEventListener("click", function () {
  state.paused = !state.paused;
  pauseBtn.textContent = state.paused ? "resume" : "pause";
});

document.getElementById("reset").addEventListener("click", function () {
  state.temp = 8;
  state.samples = [];
  state.on = true;
});

var canvas = document.getElementById("chart");
var ctx = canvas.getContext("2d");
var cw, ch;

function sizeCanvas() {
  var r = canvas.getBoundingClientRect();
  var dpr = window.devicePixelRatio || 1;
  cw = r.width;
  ch = r.height;
  canvas.width = cw * dpr;
  canvas.height = ch * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener("resize", sizeCanvas);
sizeCanvas();

function drawChart() {
  var lo = -2, hi = 38, pad = 30;
  function y(v) { return ch - pad - ((v - lo) / (hi - lo)) * (ch - 2 * pad); }
  var max = 240;
  function x(i) { return pad + (i / max) * (cw - 2 * pad); }

  ctx.clearRect(0, 0, cw, ch);
  ctx.font = "12px Arial";
  ctx.fillStyle = "#555";
  ctx.strokeStyle = "#ddd";
  for (var v = 0; v <= 35; v += 5) {
    ctx.beginPath(); ctx.moveTo(pad, y(v)); ctx.lineTo(cw - pad, y(v)); ctx.stroke();
    ctx.fillText(v, 4, y(v) + 4);
  }

  ctx.strokeStyle = "red";
  ctx.beginPath(); ctx.moveTo(pad, y(state.room)); ctx.lineTo(cw - pad, y(state.room)); ctx.stroke();
  ctx.fillStyle = "red";
  ctx.fillText("room", cw - pad - 30, y(state.room) - 4);

  ctx.strokeStyle = "blue";
  ctx.beginPath(); ctx.moveTo(pad, y(state.set)); ctx.lineTo(cw - pad, y(state.set)); ctx.stroke();
  ctx.fillStyle = "blue";
  ctx.fillText("set", cw - pad - 20, y(state.set) - 4);

  var s = state.samples;
  var off = max - s.length;
  ctx.fillStyle = "#9c9";
  for (var i = 0; i < s.length; i++) if (s[i].on) ctx.fillRect(x(i + off), ch - 12, 2, 8);

  ctx.strokeStyle = "black";
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (var j = 0; j < s.length; j++) {
    var py = y(Math.max(lo, Math.min(hi, s[j].t)));
    if (j == 0) ctx.moveTo(x(j + off), py); else ctx.lineTo(x(j + off), py);
  }
  ctx.stroke();
  ctx.lineWidth = 1;
}

var last = performance.now();
var acc = 0;
var speed = 0;

function frame(now) {
  var dt = Math.min(0.1, (now - last) / 1000);
  last = now;

  if (!state.paused) {
    var sim = dt * 30;
    var leak = (state.door ? 0.0015 : 0.0004) * (state.room - state.temp);
    var cool = state.on ? 0.014 * state.power : 0;
    state.temp += (leak - cool) * sim;
    if (state.on && state.temp <= state.set - 1.5) state.on = false;
    if (!state.on && state.temp >= state.set + 1.5) state.on = true;

    acc += dt;
    while (acc >= 0.25) {
      acc -= 0.25;
      state.samples.push({ t: state.temp, on: state.on });
      if (state.samples.length > 240) state.samples.shift();
    }
  }

  var target = state.on && !state.paused ? 110 * state.flow : 0;
  speed += (target - speed) * Math.min(1, dt * 3);
  state.offset = (state.offset + speed * dt) % L;

  for (var i = 0; i < N; i++) {
    var pos = (state.offset + (i * L) / N) % L;
    var f = pos / L;
    var pt = loop.getPointAtLength(pos);
    var col = colorAt(f);
    var gas = f > 0.28 && f < 0.66;
    dots[i].setAttribute("cx", pt.x);
    dots[i].setAttribute("cy", pt.y);
    dots[i].setAttribute("fill", gas ? "white" : col);
    dots[i].setAttribute("stroke", col);
    dots[i].setAttribute("stroke-width", 2);
  }

  document.getElementById("tnow").textContent = state.temp.toFixed(1);
  document.getElementById("cstate").textContent = state.on ? "on" : "off";
  drawChart();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
