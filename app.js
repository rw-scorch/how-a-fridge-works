(function () {
  var NS = "http://www.w3.org/2000/svg";
  var DEG = "\u00b0C";
  var AMBIENT = 22;
  var TIMESCALE = 30;
  var WINDOW = 60;
  var STEP = 0.25;

  var svg = document.getElementById("loopsvg");
  var loop = document.getElementById("loop");
  var layer = document.getElementById("particles");
  var L = loop.getTotalLength();
  var N = 60;

  var stops = [
    [0, [27, 154, 170]],
    [0.34, [127, 214, 224]],
    [0.5, [228, 87, 46]],
    [0.66, [228, 87, 46]],
    [0.84, [242, 160, 61]],
    [1, [27, 154, 170]]
  ];

  function colorAt(f) {
    for (var i = 1; i < stops.length; i++) {
      if (f <= stops[i][0]) {
        var a = stops[i - 1], b = stops[i];
        var k = (f - a[0]) / (b[0] - a[0]);
        var c = [0, 1, 2].map(function (j) { return Math.round(a[1][j] + (b[1][j] - a[1][j]) * k); });
        return "rgb(" + c.join(",") + ")";
      }
    }
    return "rgb(27,154,170)";
  }

  var dots = [];
  for (var i = 0; i < N; i++) {
    var c = document.createElementNS(NS, "circle");
    c.setAttribute("r", "5.5");
    c.setAttribute("pointer-events", "none");
    layer.appendChild(c);
    dots.push(c);
  }

  var state = {
    temp: 8,
    set: 4,
    on: true,
    door: false,
    paused: false,
    offset: 0,
    speed: 0,
    samples: []
  };

  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    state.paused = true;
  }

  var el = {
    set: document.getElementById("setpoint"),
    setout: document.getElementById("setout"),
    door: document.getElementById("door"),
    pause: document.getElementById("pause"),
    tnow: document.getElementById("tnow"),
    cstate: document.getElementById("cstate"),
    duty: document.getElementById("duty"),
    cs: document.getElementById("centerstate"),
    csub: document.getElementById("centersub"),
    title: document.getElementById("infotitle"),
    body: document.getElementById("infobody"),
    infostate: document.getElementById("infostate"),
    canvas: document.getElementById("chart")
  };

  var parts = {
    evaporator: {
      title: "Evaporator",
      body: "Low-pressure liquid refrigerant flows through coils inside the fridge. It boils at a temperature well below freezing, and boiling soaks up heat from the air around it. The food loses heat, the refrigerant gains it.",
      state: "In: cold liquid and vapor. Out: cold gas."
    },
    compressor: {
      title: "Compressor",
      body: "A small pump squeezes the gas. Squeezing raises its pressure and its temperature, so the gas leaves much hotter than the kitchen. It is the only part that needs real electricity, so the whole fridge is built around using it as little as possible.",
      state: "In: cold gas, low pressure. Out: hot gas, high pressure."
    },
    condenser: {
      title: "Condenser",
      body: "Hot gas runs through coils on the back or under the fridge. Because the gas is hotter than the room, heat flows out into the kitchen. As it cools, the gas condenses into liquid. This is the warmth you feel behind a fridge.",
      state: "In: hot gas. Out: warm liquid, still high pressure."
    },
    valve: {
      title: "Expansion valve",
      body: "A very narrow tube or valve holds the pressure back. After it, the pressure drops fast. Part of the liquid flashes into vapor, and that change pulls so much heat from the rest that the mixture falls far below freezing.",
      state: "In: warm liquid, high pressure. Out: very cold liquid and vapor, low pressure."
    }
  };

  var partEls = Array.prototype.slice.call(svg.querySelectorAll(".part"));

  function showPart(key) {
    var p = parts[key];
    el.title.textContent = p.title;
    el.body.textContent = p.body;
    el.infostate.textContent = p.state;
    partEls.forEach(function (g) { g.classList.toggle("on", g.getAttribute("data-part") === key); });
  }

  partEls.forEach(function (g) {
    var key = g.getAttribute("data-part");
    g.addEventListener("click", function () { showPart(key); });
    g.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); showPart(key); }
    });
  });

  el.set.addEventListener("input", function () {
    state.set = +el.set.value;
    el.setout.textContent = state.set + DEG;
  });

  el.door.addEventListener("click", function () {
    state.door = !state.door;
    el.door.setAttribute("aria-pressed", state.door);
    el.door.textContent = state.door ? "Close the door" : "Open the door";
  });

  el.pause.addEventListener("click", function () {
    state.paused = !state.paused;
    syncPause();
  });

  function syncPause() {
    el.pause.setAttribute("aria-pressed", state.paused);
    el.pause.textContent = state.paused ? "Resume" : "Pause";
    svg.classList.toggle("paused", state.paused);
  }
  syncPause();

  function stepSim(dt) {
    var sim = dt * TIMESCALE;
    var leak = (state.door ? 0.0015 : 0.0004) * (AMBIENT - state.temp);
    var cool = state.on ? 0.014 : 0;
    state.temp += (leak - cool) * sim;
    if (state.on && state.temp <= state.set - 1.5) state.on = false;
    if (!state.on && state.temp >= state.set + 1.5) state.on = true;
  }

  var acc = 0;
  function record(dt) {
    acc += dt;
    while (acc >= STEP) {
      acc -= STEP;
      state.samples.push({ t: state.temp, on: state.on, s: state.set });
      if (state.samples.length > WINDOW / STEP) state.samples.shift();
    }
  }

  function drawDots() {
    for (var i = 0; i < N; i++) {
      var pos = (state.offset + (i * L) / N) % L;
      var f = pos / L;
      var pt = loop.getPointAtLength(pos);
      var col = colorAt(f);
      var gas = f > 0.28 && f < 0.66;
      var d = dots[i];
      d.setAttribute("cx", pt.x);
      d.setAttribute("cy", pt.y);
      d.setAttribute("fill", gas ? "#f3f8fa" : col);
      d.setAttribute("stroke", col);
      d.setAttribute("stroke-width", gas ? 2.5 : 1);
    }
  }

  function readouts() {
    el.tnow.textContent = state.temp.toFixed(1) + DEG;
    el.tnow.className = state.temp > 9 ? "warm" : "";
    el.cstate.textContent = state.on ? "On" : "Resting";
    var n = state.samples.length;
    var on = 0;
    for (var i = 0; i < n; i++) if (state.samples[i].on) on++;
    el.duty.textContent = (n ? Math.round((on / n) * 100) : 0) + "%";
    svg.classList.toggle("running", state.on && !state.paused);
    if (state.on) {
      el.cs.textContent = "Compressor running";
      el.csub.textContent = state.door ? "Fighting the warm air from the door" : "Heat is moving out";
    } else {
      el.cs.textContent = "Compressor resting";
      el.csub.textContent = "Refrigerant is standing still";
    }
  }

  var ctx = el.canvas.getContext("2d");
  var cw = 0, ch = 0;

  function sizeCanvas() {
    var r = el.canvas.getBoundingClientRect();
    var dpr = window.devicePixelRatio || 1;
    cw = r.width; ch = r.height;
    el.canvas.width = Math.round(cw * dpr);
    el.canvas.height = Math.round(ch * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function drawChart() {
    var padL = 44, padR = 14, padT = 14, padB = 40;
    var w = cw - padL - padR, h = ch - padT - padB;
    var lo = -2, hi = 24;
    function y(v) { return padT + h - ((v - lo) / (hi - lo)) * h; }
    function x(i) { return padL + (i / (WINDOW / STEP - 1)) * w; }

    ctx.clearRect(0, 0, cw, ch);
    ctx.font = "13px 'Source Serif 4', Georgia, serif";
    ctx.textBaseline = "middle";

    ctx.strokeStyle = "rgba(16,48,59,0.15)";
    ctx.fillStyle = "#4a6a76";
    ctx.lineWidth = 1;
    ctx.textAlign = "right";
    for (var v = 0; v <= 20; v += 5) {
      ctx.beginPath(); ctx.moveTo(padL, y(v)); ctx.lineTo(padL + w, y(v)); ctx.stroke();
      ctx.fillText(v + DEG, padL - 8, y(v));
    }

    ctx.strokeStyle = "#e4572e";
    ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.moveTo(padL, y(AMBIENT)); ctx.lineTo(padL + w, y(AMBIENT)); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#a63a1a";
    ctx.textAlign = "left";
    ctx.fillText("Kitchen " + AMBIENT + DEG, padL + 6, y(AMBIENT) + 12);

    var s = state.samples;
    var off = WINDOW / STEP - s.length;

    ctx.fillStyle = "rgba(27,154,170,0.16)";
    ctx.fillRect(padL, y(state.set + 1.5), w, y(state.set - 1.5) - y(state.set + 1.5));

    ctx.fillStyle = "#1b9aaa";
    for (var i = 0; i < s.length; i++) {
      if (s[i].on) ctx.fillRect(x(i + off), padT + h + 8, Math.max(1.5, w / (WINDOW / STEP)), 9);
    }

    if (s.length > 1) {
      ctx.strokeStyle = "#10303b";
      ctx.lineWidth = 2.5;
      ctx.lineJoin = "round";
      ctx.beginPath();
      for (var j = 0; j < s.length; j++) {
        var px = x(j + off), py = y(Math.max(lo, Math.min(hi, s[j].t)));
        if (j === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    ctx.fillStyle = "#4a6a76";
    ctx.textAlign = "left";
    ctx.fillText("30 min ago", padL, ch - 8);
    ctx.textAlign = "right";
    ctx.fillText("now", padL + w, ch - 8);
    ctx.textAlign = "left";
    ctx.fillText("Compressor on", padL + 90, ch - 8);
    ctx.fillStyle = "#1b9aaa";
    ctx.fillRect(padL + 74, ch - 13, 12, 9);
  }

  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!state.paused) {
      stepSim(dt);
      record(dt);
    }
    var target = state.on && !state.paused ? 110 : 0;
    state.speed += (target - state.speed) * Math.min(1, dt * 3);
    state.offset = (state.offset + state.speed * dt) % L;
    drawDots();
    readouts();
    drawChart();
    requestAnimationFrame(frame);
  }

  window.addEventListener("resize", sizeCanvas);
  sizeCanvas();
  showPart("evaporator");
  requestAnimationFrame(frame);

  var questions = [
    {
      q: "Where does the heat from your food end up?",
      o: ["It is destroyed by the cold", "It is released into the kitchen through the coils", "It is stored in the freezer", "It leaks out through the door seal"],
      a: 1,
      why: "The loop carries heat from the evaporator to the condenser, which gives it to the room air."
    },
    {
      q: "What does the expansion valve do?",
      o: ["It adds pressure to the gas", "It stores spare refrigerant", "It drops the pressure so the refrigerant turns very cold", "It measures the inside temperature"],
      a: 2,
      why: "The sudden pressure drop makes some liquid flash to vapor, and that pulls the rest far below freezing."
    },
    {
      q: "Why does the compressor switch on and off?",
      o: ["A timer runs it every hour", "A thermostat compares the inside temperature with your setting", "It overheats and has to rest", "It only runs when the door is opened"],
      a: 1,
      why: "The thermostat starts the compressor when the box is a little too warm and stops it when the box is a little too cold."
    },
    {
      q: "A fridge is left with its door open in a closed room. What happens to the room?",
      o: ["It slowly cools down", "It stays the same temperature", "It slowly warms up", "It gets damp but not cooler or warmer"],
      a: 2,
      why: "The room receives the pumped heat plus the electrical energy the compressor uses, so it ends up warmer."
    }
  ];

  var box = document.getElementById("quizbox");
  var scoreEl = document.getElementById("score");
  var answered = 0, correct = 0;

  questions.forEach(function (item) {
    var wrap = document.createElement("div");
    wrap.className = "q";
    var h = document.createElement("h3");
    h.textContent = item.q;
    wrap.appendChild(h);
    var list = document.createElement("div");
    list.className = "opts";
    var msg = document.createElement("p");
    msg.className = "why-answer";
    var done = false;

    item.o.forEach(function (text, idx) {
      var b = document.createElement("button");
      b.type = "button";
      b.textContent = text;
      b.addEventListener("click", function () {
        if (done) return;
        done = true;
        answered++;
        var btns = list.querySelectorAll("button");
        if (idx === item.a) { correct++; b.classList.add("right"); }
        else { b.classList.add("wrong"); btns[item.a].classList.add("right"); }
        msg.textContent = item.why;
        if (answered === questions.length) {
          scoreEl.textContent = "You got " + correct + " of " + questions.length + ".";
        }
      });
      list.appendChild(b);
    });

    wrap.appendChild(list);
    wrap.appendChild(msg);
    box.appendChild(wrap);
  });
})();
