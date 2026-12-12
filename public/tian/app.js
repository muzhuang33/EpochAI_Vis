(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const canvas = $("raceCanvas"), runnerCanvas = $("runnerCanvas");
  let ctx = canvas.getContext("2d");
  const trackCtx = ctx, runnerCtx = runnerCanvas.getContext("2d");
  const stage = $("stage"), slider = $("timeSlider");
  const all = Array.isArray(window.EPOCH_MODELS) ? window.EPOCH_MODELS : [];
  const valid = all.filter(m => m.compute > 0 && Number.isFinite(+new Date(m.date)))
    .sort((a, b) => a.date.localeCompare(b.date));
  if (!valid.length) { $("narrationText").textContent = "No usable training-compute records found."; return; }
  const start = +new Date(valid[0].date + "T00:00:00Z");
  const end = +new Date(valid[valid.length - 1].date + "T00:00:00Z");
  const logMin = Math.log10(Math.min(...valid.map(m => m.compute)));
  const byCompute = valid.slice().sort((a,b) => a.compute-b.compute || a.date.localeCompare(b.date));
  const computeRank = new Map(byCompute.map((m,i) => [m,i]));
  const eventTimes = valid.map(m => +new Date(m.date + "T00:00:00Z"));
  const YEAR_MS = 365.2425 * 86400000;
  const logPx = 75, rankPx = 10;
  let w = 1, h = 1, dpr = 1, worldBase = 0;
  let time = start, running = true, speed = 1, motion = 0, gaitClock = 0, previous = 0;
  let released = 0, runners = [], camera = 0, leader = null, selected = null;
  let pointer = null, pinnedHead = null, hoveredId = null;
  let lastShownMonth = "";
  let nextStoryIndex = 0, storyRemaining = 0, overviewStoryIndex = 0;
  let activeStoryModel = null, activeStoryAt = null, spotlightModelName = null, spotlightMix = 0;
  let mode = "race", overviewElapsed = 0, overviewStartCamera = 0;
  let overviewAnchor = 0;
  const overviewDuration = 12, overviewEnding = 44;
  const format = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 3 });
  const palette = {
    medicine:"#B8F1CC", mathematics:"#FDFD96", language:"#AEC6CF",
    vision:"#FFB347", robotics:"#B8F1ED", games:"#FFD1DC",
    speech:"#B7D28D", multimodal:"#D9B8F1", other:"#B39EB5", economics:"#F1B8E4"
  };
  function getCostume(m) {
    const names = (m.domain || []).map(x => String(x).toLowerCase());
    const has = pattern => names.some(x => pattern.test(x));
    if (has(/medicine|biology|health|medical/)) return "medicine";
    if (has(/economic|financ|business/)) return "economics";
    if (has(/mathemat/)) return "mathematics";
    if (has(/robot/)) return "robotics";
    if (has(/game/)) return "games";
    if (has(/speech|audio|music/)) return "speech";
    if (has(/multimodal/)) return "multimodal";
    if (has(/vision|image|video/)) return "vision";
    if (has(/language|code|program/)) return "language";
    return "other";
  }
  const costumeName = {
    medicine:"Medicine / biology", economics:"Economics / finance", mathematics:"Mathematics",
    language:"Language / code", vision:"Vision", robotics:"Robotics",
    games:"Games", speech:"Speech", multimodal:"Multimodal", other:"Other"
  };
  const shownDomains = new Set(valid.map(getCostume));
  $("domainLegend").innerHTML = Object.keys(palette).filter(key => shownDomains.has(key)).map(key =>
    '<span class="domain-key"><i style="background:'+palette[key]+'"></i>'+costumeName[key]+'</span>'
  ).join("");
  function scaleFor(m) {
    if (!(m.params > 0)) return 0.94;
    return Math.max(0.8, Math.min(1.22, 0.8 + (Math.log10(m.params) - 2) / 28));
  }
  // A monotone density warp: retain compute order, give crowded observations room.
  function targetFor(m) {
    return worldBase + (Math.log10(m.compute)-logMin)*logPx + computeRank.get(m)*rankPx;
  }
  // Put powers of ten on the same density-warped scale as the runners.
  function worldForCompute(value) {
    let lo = 0, hi = byCompute.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (byCompute[mid].compute < value) lo = mid + 1;
      else hi = mid;
    }
    if (lo <= 0) return targetFor(byCompute[0]);
    if (lo >= byCompute.length) return targetFor(byCompute[byCompute.length - 1]);
    const lower = byCompute[lo - 1], upper = byCompute[lo];
    const span = Math.log10(upper.compute) - Math.log10(lower.compute);
    const t = span > 0 ? (Math.log10(value) - Math.log10(lower.compute)) / span : 1;
    return targetFor(lower) + (targetFor(upper) - targetFor(lower)) * t;
  }
  const superscript = n => String(n).replace(/[0-9-]/g, c => ({"0":"⁰","1":"¹","2":"²","3":"³","4":"⁴","5":"⁵","6":"⁶","7":"⁷","8":"⁸","9":"⁹","-":"⁻"}[c]));
  function computeTickLabel(value) {
    const [mantissa, exponent] = value.toExponential(1).split("e");
    return (mantissa === "1.0" ? "" : mantissa + " × ") + "10" + superscript(+exponent);
  }
  function densityAt(t) {
    let sum=0;
    for(const event of eventTimes) {
      const distance=Math.abs(event-t)/YEAR_MS;
      if(distance<1) sum+=1-distance;
    }
    const coverage=(Math.min(1,(t-start)/YEAR_MS)+Math.min(1,(end-t)/YEAR_MS))/2;
    return sum/Math.max(.5,coverage);
  }
  function timeRate(density) {
    // Roughly two to three model arrivals per second during crowded years.
    return Math.max(.035,Math.min(2.2,2.4/(density+.8)));
  }
  function storyTimeRate(density) {
    const normal=speed*timeRate(density);
    if(storyRemaining<=0) return normal;
    // The date always advances. It eases toward the next story beat while a
    // sentence is visible, keeping the narration near its historical moment.
    if(activeStoryAt===start) return Math.min(normal,.02);
    const next=storyBeats[nextStoryIndex];
    if(!next || next.at<=time) return Math.min(normal,.02);
    return Math.min(normal,Math.max(.006,(next.at-time)/YEAR_MS/(storyRemaining+1)));
  }
  function keepLeaderInFrame() {
    if (!leader) return;
    const rightLimit = w - Math.min(96, w * .2);
    camera = Math.max(camera, leader.x - rightLimit);
  }
  function figureBaseScale() {
    return Math.max(.62, Math.min(.84, h / 650)) * Math.max(.88, Math.min(1.05, w / 950));
  }
  function resize() {
    const rect = stage.getBoundingClientRect();
    const oldBase = worldBase;
    w = rect.width; h = rect.height; dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    runnerCanvas.width = canvas.width; runnerCanvas.height = canvas.height;
    trackCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    runnerCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const laneGap = (bandY(4) - bandY(0)) / 4;
    [...$("laneRail").children].forEach((label, i) => {
      label.style.top = (bandY(i) - laneGap / 2 - 12) + "px";
    });
    worldBase = w * 0.55;
    const delta = worldBase - oldBase;
    for (const r of runners) r.x += delta;
    if (oldBase) camera += delta;
    if (mode === "race" || mode === "finish") keepLeaderInFrame();
  }
  function bandFor(m) {
    if (!(m.params > 0)) return 4;
    if (m.params >= 1e11) return 0;
    if (m.params >= 1e9) return 1;
    if (m.params >= 1e6) return 2;
    return 3;
  }
  function bandY(band) {
    const top = Math.max(120, Math.min(160, h * .31)), bottom = h - 34;
    return top + band * (bottom - top) / 4;
  }
  function runnerY(r) {
    const offset = ((r.id * 7) % 3 - 1) * 6;
    return bandY(r.band) + offset;
  }
  function releaseUntil(instant = false) {
    const iso = new Date(time).toISOString().slice(0, 10);
    let newest = null;
    while (released < valid.length && valid[released].date <= iso) {
      const m = valid[released];
      const r = { m, id: released, x: instant ? targetFor(m) : camera - 88,
        band: bandFor(m), birth: motion, costume: getCostume(m),
        scale: scaleFor(m), phase: released * 1.7 };
      runners.push(r); released++; newest = r;
    }
    if (newest) lastShownMonth="";
  }
  function rebuild(at) {
    time = Math.max(start, Math.min(end, at));
    runners = []; released = 0; selected = null;
    $("modelCard").classList.add("hidden");
    pinnedHead = null; hoveredId = null;
    $("runnerTooltip").classList.add("hidden");
    motion = 0; gaitClock = 0; camera = 0; leader = null;
    mode="race";overviewElapsed=0;overviewStoryIndex=0;storyRemaining=0;
    activeStoryModel=null;activeStoryAt=null;spotlightModelName=null;spotlightMix=0;
    releaseUntil(true);
    leader = runners.reduce((best, r) => !best || r.x > best.x ? r : best, null);
    camera = Math.max(0, (leader?.x || 0) - w * .56);
    keepLeaderInFrame();
    if(time===start) {
      nextStoryIndex=0;
      showStory(storyBeats[nextStoryIndex++]);
    } else {
      nextStoryIndex=storyBeats.findIndex(beat=>beat.at>time);
      if(nextStoryIndex<0) nextStoryIndex=storyBeats.length;
      showStory(storyBeats[nextStoryIndex-1]);
    }
    updateLabels(true); draw();
  }
  function tick(now) {
    if (!previous) previous = now;
    const dt = Math.min(.08, (now - previous) / 1000);
    previous = now;
    if (running) {
      motion += dt;
      const density=densityAt(time);
      gaitClock+=dt*(1+Math.min(.3,density/220));
      if(mode==="race"||mode==="finish") {
        advanceRaceStory(dt);
        if(mode==="race") {
          const nextDate=storyBeats[nextStoryIndex]?.at;
          const limit=nextDate>time?nextDate:end;
          time=Math.min(end,limit,time+dt*storyTimeRate(density)*YEAR_MS);
          releaseUntil();
          if(time>=end) mode="finish";
          advanceRaceStory(0);
        }
        const spotlightTarget=activeStoryModel&&storyRemaining>0?1:0;
        spotlightMix+=(spotlightTarget-spotlightMix)*(1-Math.exp(-dt/0.65));
      }
      if(mode==="race"||mode==="finish") {
        const easing=1-Math.exp(-dt/2.7);
        const maxStep=(175+Math.min(115,density*1.7))*Math.min(speed,2)*dt;
        for(const r of runners) {
          const diff=targetFor(r.m)-r.x;
          r.x+=Math.sign(diff)*Math.min(Math.abs(diff)*easing,maxStep);
        }
        leader=runners.reduce((best,r)=>!best||r.x>best.x?r:best,null);
        const desired=Math.max(0,(leader?.x||0)-w*.56);
        const cameraDiff=desired-camera;
        camera+=Math.sign(cameraDiff)*Math.min(Math.abs(cameraDiff)*(1-Math.exp(-dt/1.25)),220*dt);
        keepLeaderInFrame();
        if(mode==="finish"&&nextStoryIndex>=storyBeats.length&&storyRemaining<=0) beginOverview();
      } else if(mode==="overview") {
        overviewElapsed=Math.min(overviewEnding,overviewElapsed+dt);
        const settle=1-Math.exp(-dt/2);
        for(const r of runners) r.x+=(targetFor(r.m)-r.x)*settle;
        while(overviewStoryIndex<overviewBeats.length&&overviewElapsed>=overviewBeats[overviewStoryIndex].at) {
          showStory(overviewBeats[overviewStoryIndex++]);
        }
        if(overviewElapsed>=overviewEnding) {
          mode="complete";running=false;
          $("playButton").textContent="▶";$("playButton").setAttribute("aria-label","Replay from the start");
          updateLabels(true);
        }
      }
      updateLabels();
    }
    draw();
    requestAnimationFrame(tick);
  }
  function beginOverview() {
    mode="overview";overviewElapsed=0;overviewStoryIndex=0;storyRemaining=0;
    activeStoryModel=null;spotlightModelName=null;spotlightMix=0;
    $("storyNarration").classList.remove("playing");
    overviewStartCamera=camera;
    overviewAnchor=leader?.x||targetFor(byCompute[byCompute.length-1]);
    updateLabels(true);
  }
  function formatCompute(n) {
    const p = Math.floor(Math.log10(n));
    return format.format(n / 10 ** p) + " × 10" + superscript(p) + " FLOP";
  }
  const dateOf = iso => +new Date(iso + "T00:00:00Z");
  const modelDate = name => {
    const model = valid.find(m => m.name === name);
    return model ? dateOf(model.date) : null;
  };
  const storyBeats = [
    {at:start,line:"Who are these runners? They are not people—each one represents an AI model."},
    {at:start,line:"We give models human silhouettes so you can follow their stories as new ideas join the field."},
    {at:start,line:"When a model appears, it joins the track. Farther ahead means more recorded training compute."},
    {at:start,model:"Theseus",line:"Who is the first runner? Meet Theseus, Claude Shannon’s mechanical mouse that learned its way through a maze."},
    {at:start,model:"Theseus",line:"In this dataset, Theseus begins the race with just 40 recorded training FLOP."},
    {at:modelDate("Perceptron Mark I"),model:"Perceptron Mark I",line:"Here comes Perceptron Mark I. It learned to recognize simple patterns from examples—a new way for machines to learn."},
    {at:modelDate("Pandemonium (morse)"),model:"Pandemonium (morse)",line:"Pandemonium (morse) arrives. The recorded training-compute frontier has crossed a million FLOP."},
    {at:dateOf("1963-01-01"),line:"Curious about one of them? Click a runner to see its name, field, and creators."},
    {at:dateOf("1970-01-01"),line:"The track looks quiet. What was happening in AI beyond these compute records?"},
    {at:dateOf("1975-01-01"),line:"Researchers built expert systems, using human-written rules to solve problems in specialized fields."},
    {at:modelDate("Neocognitron"),model:"Neocognitron",line:"In 1980, Neocognitron joins the vision lane. Learning to recognize images is becoming its own line of research."},
    {at:dateOf("1986-10-01"),line:"Neural networks gained momentum again. Backpropagation helped them learn by adjusting their connections after mistakes."},
    {at:modelDate("NetTalk (dictionary)"),model:"NetTalk (dictionary)",line:"Could a network learn to read aloud? NetTalk learned to turn written words into speech."},
    {at:modelDate("NetTalk (dictionary)"),model:"NetTalk (dictionary)",line:"NetTalk also takes the recorded training-compute frontier beyond a billion FLOP."},
    {at:modelDate("Neural LM"),model:"Neural LM",line:"Neural LM crosses 10¹⁵ FLOP. Remember Theseus and its 40 FLOP? Training has reached a very different scale."},
    {at:modelDate("TD-Gammon"),model:"TD-Gammon",line:"In 1992, TD-Gammon enters the games lane. Learning through play is becoming another path forward."},
    {at:modelDate("LSTM"),model:"LSTM",line:"LSTM joins in 1997. Researchers are looking for ways to help networks carry information across longer sequences."},
    {at:modelDate("KN-LM"),model:"KN-LM",line:"By 2007, language models such as KN-LM are training at a scale far beyond the early neural networks."},
    {at:dateOf("2010-01-01"),line:"More models are arriving. What began with one runner is becoming a crowded field."},
    {at:modelDate("AlexNet"),model:"AlexNet",line:"Look for AlexNet. Its deep network sharply improved image recognition on ImageNet, showing what new methods and GPUs could achieve together."},
    {at:modelDate("GANs"),model:"GANs",line:"GANs arrive in 2014. Image generation is becoming another vivid part of the AI story."},
    {at:dateOf("2016-03-01"),model:"AlphaGo Lee",line:"Remember AlphaGo Lee? It defeated Go champion Lee Sedol four games to one. AI had taken on a famously difficult game."},
    {at:modelDate("Transformer"),model:"Transformer",line:"Another important runner arrives: Transformer. Its attention-based design offers a new way to work with language."},
    {at:modelDate("BERT-Large"),model:"BERT-Large",line:"BERT-Large joins the language lane in 2018. The field now has many different ideas for working with text."},
    {at:modelDate("GPT-3 175B (davinci)"),model:"GPT-3 175B (davinci)",line:"GPT-3 shows something striking: give it a few examples in a prompt, and it can attempt a new language task."},
    {at:modelDate("DALL-E"),model:"DALL-E",line:"DALL·E joins the field. Describe an image in words, and this model can generate one."},
    {at:modelDate("FLAN 137B"),model:"FLAN 137B",line:"FLAN 137B becomes the first model in these records to reach 10²⁴ training FLOP."},
    {at:modelDate("InstructGPT 175B"),model:"InstructGPT 175B",line:"In 2022, InstructGPT arrives. Following a person's instructions is becoming a central challenge for language models."},
    {at:modelDate("GPT-4 (Mar 2023)"),model:"GPT-4 (Mar 2023)",line:"GPT-4 enters in 2023. Text and images are coming together in one model."},
    {at:modelDate("Gemini 1.0 Ultra"),model:"Gemini 1.0 Ultra",line:"Gemini 1.0 Ultra joins later that year. Multimodal models are no longer a side story."},
    {at:modelDate("Llama 3.1-405B"),model:"Llama 3.1-405B",line:"Meta's Llama 3.1-405B joins in 2024. More teams are building models on this scale."},
    {at:modelDate("DeepSeek-V3"),model:"DeepSeek-V3",line:"DeepSeek-V3 arrives at the end of 2024. This research effort is reaching across countries and labs."},
    {at:modelDate("Grok 3"),model:"Grok 3",line:"Grok 3 crosses 10²⁶ training FLOP in these records. The scale has climbed again."},
    {at:modelDate("Grok 3"),model:"Grok 3",line:"Alongside Grok 3, xAI introduced a Think variant that can spend more time exploring and checking solutions to difficult problems."},
    {at:dateOf("2026-01-01"),line:"By 2026, hundreds of models have entered the track. Vision, speech, language, games, and more now share this history."},
    {at:end,line:"We have followed the front of the race. Now let’s widen the view and meet the whole field."}
  ].filter(beat=>Number.isFinite(beat.at)).sort((a,b)=>a.at-b.at);
  const overviewBeats = [
    {at:4,line:"From Theseus in 1950 to the models of 2026, seventy-six years of research come into view."},
    {at:12,line:"Behind every runner are people who asked questions, built methods, tested ideas, and tried again."},
    {at:20,line:"Across generations, their work opened new paths in vision, speech, language, image creation, and reasoning."},
    {at:28,line:"These "+valid.length+" runners mark seventy-six years of questions, experiments, and persistence. The race is still unfolding—and so is the work of the people behind it."}
  ];
  function showStory(beat) {
    if(!beat) return;
    activeStoryModel=beat.model||null;
    activeStoryAt=beat.at;
    if(activeStoryModel) spotlightModelName=activeStoryModel;
    const panel=$("storyNarration");
    $("narrationText").textContent=beat.line;
    panel.classList.remove("playing");
    void panel.offsetWidth;
    panel.classList.add("playing");
    panel.style.animationPlayState=running?"running":"paused";
    storyRemaining=6.8;
  }
  function syncStoryPlayback() {
    $("storyNarration").style.animationPlayState=running?"running":"paused";
  }
  function advanceRaceStory(dt) {
    if(storyRemaining>0) {
      storyRemaining=Math.max(0,storyRemaining-dt);
      if(storyRemaining>0) return;
      activeStoryModel=null;
    }
    if(nextStoryIndex<storyBeats.length&&storyBeats[nextStoryIndex].at<=time) {
      showStory(storyBeats[nextStoryIndex++]);
    }
  }
  function updateLabels(force = false) {
    const d = new Date(time), year = d.getUTCFullYear(), month = d.getUTCMonth() + 1;
    const key = year + "-" + month;
    if (key === lastShownMonth && !force) return;
    lastShownMonth = key;
    $("filmDate").textContent = year + " · " + String(month).padStart(2, "0");
    $("filmCount").textContent = released + " runners with compute records";
    $("yearHero").textContent = mode==="overview"||mode==="complete"?"FIELD":year;
    $("timelineFocusYear").textContent = year;
    $("timelineFocusMonth").textContent = new Intl.DateTimeFormat("en", {month:"short",timeZone:"UTC"}).format(d);
    slider.value = String(Math.round((time - start) / (end - start) * 1000));
    const density=densityAt(time);
    $("filmPace").textContent=mode==="overview"||mode==="complete"?"Camera pulls back · the whole field":
      mode==="finish"?"The last runners are arriving":"About "+format.format(density)+" new models / year · "+(density>18?"slow motion":density>5?"steady pace":"fast forward");
    const ticks = [];
    const tickGap = w < 700 ? 72 : 100;
    for (let y = Math.floor(year / 5) * 5 - 15; y <= year + 15; y += 5) {
      if (y < 1950 || y > 2026) continue;
      const x = 50 + (y - (year + (month - 1) / 12)) * tickGap / 5;
      if (x > 3 && x < 97) ticks.push('<span class="tick" style="left:' + x + '%">' + y + '</span>');
    }
    $("timelineTicks").innerHTML = ticks.join("");
  }
  function roundLine(points, color, width) {
    ctx.beginPath(); ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.stroke();
  }
  function ellipse(x, y, rx, ry, fill) {
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = fill; ctx.fill();
  }
  function silhouetteLimb(points, width, fill) {
    roundLine(points, "#f8ead2", width + 2.6);
    roundLine(points, fill, width);
  }
  function figure(r, sx, gy, shrink=1) {
    const sc = r.scale * figureBaseScale() * shrink;
    const cycle = (gaitClock * 1.48 + r.phase / (Math.PI * 2)) % 1;
    const ph = cycle * Math.PI * 2;
    const bob = 2.4 * Math.abs(Math.sin(ph));
    const body = palette[r.costume];
    ctx.save(); ctx.translate(sx, gy - bob); ctx.scale(sc, sc);
    if (r.m.frontier) {
      ctx.shadowColor = "#e7bb61"; ctx.shadowBlur = 8;
      ellipse(0,-51,22,39,"#e7bb6124"); ctx.shadowBlur = 0;
    }
    const newness = Math.max(0, 1 - (motion - r.birth) / 4);
    if (newness && motion > .01) {
      ctx.strokeStyle = "rgba(255,224,169," + newness*.9 + ")";
      ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0,-48,31+(1-newness)*13,0,Math.PI*2); ctx.stroke();
    }
    // A rounded silhouette, drawn from back to front to keep limbs readable.
    const poses = [
      // Foot X/Y, knee X/Y. The heel folds back after toe-off, then
      // stays behind the leading knee until the leg reaches for landing.
      [30,0,16,-24], [5,0,10,-24], [-25,0,-11,-22], [-30,-22,-14,-23],
      [-25,-32,-9,-21], [-10,-31,9,-24], [8,-26,19,-21], [25,-12,18,-23], [30,0,16,-24]
    ];
    function pose(t) {
      const at=((t%1)+1)%1*8, i=Math.floor(at), f=at-i;
      const smooth=f*f*(3-2*f);
      return poses[i].map((v,j)=>v+(poses[i+1][j]-v)*smooth);
    }
    function leg(t,front) {
      const p=pose(t), knee=[p[2],p[3]], foot=[p[0],p[1]];
      silhouetteLimb([[0,-45],knee,foot],front?10.5:9.5,body);
      silhouetteLimb([[foot[0]-3,foot[1]+1],[foot[0]+12,foot[1]+2]],front?8.5:7.5,body);
    }
    function runningArm(shoulder, phase, fill, upperLength=22, forearmLength=17) {
      // The upper arm swings around the shoulder. Both bent forearms keep
      // their hands to the right of their elbows; on the back swing the
      // forearm rotates below the elbow instead of pointing up.
      const upperAngle = Math.PI / 2 - .98 * Math.cos(phase);
      const forearmAngle = .15 - .55 * Math.cos(phase - .25);
      const elbow = [shoulder[0] + upperLength * Math.cos(upperAngle),
                     shoulder[1] + upperLength * Math.sin(upperAngle)];
      const hand = [elbow[0] + forearmLength * Math.cos(forearmAngle),
                    elbow[1] + forearmLength * Math.sin(forearmAngle)];
      silhouetteLimb([shoulder, elbow, hand], 9.5, fill);
    }
    leg(cycle+.5,false);
    runningArm([-9,-78],ph,body,26,14);
    leg(cycle,true);

    // The entire silhouette carries the domain color; the pale edge keeps
    // overlapping runners readable against the track.
    roundLine([[-6,-45],[7,-80]],"#f8ead2",31);
    roundLine([[-6,-45],[7,-80]],body,28);
    runningArm([10,-78],ph+Math.PI,body);
    ctx.beginPath();ctx.arc(13,-99,13,0,Math.PI*2);
    ctx.fillStyle=body;ctx.fill();ctx.strokeStyle="#f8ead2";ctx.lineWidth=2.6;ctx.stroke();
    ctx.restore();
  }
  function miniFigure(r,x,y,shrink) {
    const s=r.scale*shrink*1.12;
    const swing=Math.cos(gaitClock*8+r.phase);
    const body=palette[r.costume];
    ctx.save();ctx.translate(x,y);ctx.scale(s,s);
    const stride=8+7*Math.abs(swing);
    silhouetteLimb([[-1,-16],[-7,-8],[-stride,0]],4.5,body);
    silhouetteLimb([[-1,-16],[7,-8],[stride,0]],4.5,body);
    roundLine([[-3,-16],[5,-34]],"#f8ead2",13);
    roundLine([[-3,-16],[5,-34]],body,11);
    silhouetteLimb([[5,-32],[11,-25],[18,-29]],4,body);
    ctx.beginPath();ctx.arc(7,-43,7,0,Math.PI*2);
    ctx.fillStyle=body;ctx.fill();ctx.strokeStyle="#f8ead2";ctx.lineWidth=1.5;ctx.stroke();
    ctx.restore();
  }
  function viewState() {
    if(mode==="race"||mode==="finish") {
      const ordinary=world=>world-camera;
      const focus=spotlightModelName&&runners.find(r=>r.m.name===spotlightModelName);
      if(!focus||spotlightMix<.01||ordinary(targetFor(focus.m))>105) {
        return {x:ordinary,shrink:1,overview:false};
      }
      const margin=Math.min(120,Math.max(65,w*.11));
      const gap=Math.max(1,(leader?.x||focus.x)-focus.x);
      const zoom=Math.min(1,(w-2*margin)/gap);
      const featured=world=>margin+(world-focus.x)*zoom;
      const blend=spotlightMix;
      return {
        x:world=>ordinary(world)*(1-blend)+featured(world)*blend,
        shrink:1-(1-Math.max(.7,Math.pow(zoom,.25)))*blend,
        overview:false
      };
    }
    const t=Math.min(1,overviewElapsed/overviewDuration);
    const eased=t*t*(3-2*t);
    const first=targetFor(byCompute[0]);
    const finalScale=Math.min(1,(w-160)/Math.max(1,overviewAnchor-first));
    const zoom=Math.exp(Math.log(finalScale)*eased);
    const startAnchorScreen=overviewAnchor-overviewStartCamera;
    const anchorScreen=startAnchorScreen+(w-80-startAnchorScreen)*eased;
    return {
      x:world=>anchorScreen+(world-overviewAnchor)*zoom,
      shrink:Math.max(.24,Math.pow(zoom,.39)),
      overview:true,
      progress:eased
    };
  }
  function visibleRunners(view) {
    const inFrame = runners.filter(r => view.x(r.x) > -42 && view.x(r.x) < w+45);
    if(view.overview) return inFrame;
    const leaders=inFrame.sort((a,b)=>b.x-a.x).slice(0,90);
    const featured=spotlightModelName&&inFrame.find(r=>r.m.name===spotlightModelName);
    if(featured&&!leaders.includes(featured)) leaders.push(featured);
    return leaders;
  }
  function headPosition(r, view) {
    const x = view.x(r.x), y = runnerY(r);
    if (view.shrink < .32) {
      const s = r.scale * view.shrink * 1.12;
      return {x:x+7*s, y:y-43*s, radius:Math.max(8,7*s+4)};
    }
    const s = r.scale * figureBaseScale() * view.shrink;
    const cycle = (gaitClock * 1.48 + r.phase / (Math.PI * 2)) % 1;
    const bob = 2.4 * Math.abs(Math.sin(cycle * Math.PI * 2));
    return {x:x+13*s, y:y-(99+bob)*s, radius:Math.max(13,13*s+5)};
  }
  function headAt(x,y,view,visible) {
    let found=null, best=Infinity;
    for(const r of visible) {
      const head=headPosition(r,view);
      if(head.x<114 || head.x>w || head.y<24) continue;
      const distance=Math.hypot(x-head.x,y-head.y);
      if(distance<head.radius && distance<best) {found=r;best=distance;}
    }
    return found;
  }
  function updateHover(view,visible) {
    const r = pinnedHead ? visible.find(item=>item.id===pinnedHead.id) :
      pointer ? headAt(pointer.x,pointer.y,view,visible) : null;
    const tooltip=$("runnerTooltip");
    if(!r) {hoveredId=null;tooltip.classList.add("hidden");return;}
    if(hoveredId!==r.id) {
      const org=(r.m.org||[])[0]||"Organization not recorded";
      $("tooltipName").textContent=r.m.name;
      $("tooltipSummary").textContent=r.m.date.slice(0,4)+" · "+costumeName[r.costume]+" · "+org+"\n"+
        formatCompute(r.m.compute)+" training compute";
      hoveredId=r.id;
    }
    const head=headPosition(r,view);
    const half=Math.min(135,Math.max(60,w/2-12));
    tooltip.style.left=Math.max(half,Math.min(w-half,head.x))+"px";
    const below=head.y<85;
    tooltip.style.top=(below?head.y+17:head.y-14)+"px";
    tooltip.classList.toggle("below",below);
    tooltip.classList.remove("hidden");
  }
  function spotlightMark(r,view) {
    const x=view.x(r.x), y=runnerY(r);
    const s=r.scale*figureBaseScale()*view.shrink;
    ctx.save();
    ctx.beginPath();ctx.ellipse(x+5*s,y-51*s,30*s,59*s,0,0,Math.PI*2);
    ctx.fillStyle="rgba(255,246,184,.15)";ctx.fill();
    ctx.strokeStyle="#fff6bb";ctx.lineWidth=3;
    ctx.shadowColor="#fff4a0";ctx.shadowBlur=20;ctx.stroke();
    ctx.restore();
  }
  function spotlightName(r,view) {
    const head=headPosition(r,view), name=r.m.name;
    ctx.save();ctx.font="700 12px Trebuchet MS, sans-serif";
    const width=Math.min(w-16,ctx.measureText(name).width+20);
    const left=Math.max(8,Math.min(w-width-8,head.x-width/2));
    const top=Math.max(5,head.y-42);
    ctx.fillStyle="#fff9e8";ctx.fillRect(left,top,width,25);
    ctx.fillStyle="#294130";ctx.textAlign="left";ctx.textBaseline="middle";
    ctx.fillText(name,left+10,top+12.5,width-20);
    ctx.restore();
  }
  function draw() {
    ctx=trackCtx;
    trackCtx.clearRect(0,0,w,h);
    runnerCtx.clearRect(0,0,w,h);
    const view=viewState();
    // Vertical position is model parameter count, grouped into readable bands.
    ctx.fillStyle="#ad5742";ctx.fillRect(0,0,w,h);
    // Grass beyond the track and the pale curb give the scene a campus field.
    ctx.fillStyle="#54774e";ctx.fillRect(0,0,w,19);
    ctx.fillStyle="#e9d8ae";ctx.fillRect(0,19,w,5);
    const laneGap=(bandY(4)-bandY(0))/4;
    for(let i=0;i<5;i++) {
      const y=bandY(i);
      ctx.fillStyle=i%2===0?"#bc654e":"#b45c46";
      ctx.fillRect(0,y-laneGap/2,w,laneGap);
      ctx.strokeStyle="#f9e8c69c";ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(0,y+laneGap/2);ctx.lineTo(w,y+laneGap/2);ctx.stroke();
    }
    const dashOffset = ((camera*.7 + motion*90) % 95 + 95) % 95;
    for(let x=-95-dashOffset;x<w+95;x+=95) {
      ctx.fillStyle="#f5e2be70";ctx.fillRect(x,h-24,50,3);
    }
    // Major marks show powers of ten. Data-value marks fill long, density-warped gaps.
    ctx.strokeStyle="#f8e7cda0";ctx.lineWidth=1;
    ctx.beginPath();ctx.moveTo(0,h-35);ctx.lineTo(w,h-35);ctx.stroke();
    const occupied=[];
    ctx.textAlign="center";
    for(let exponent=Math.ceil(logMin);exponent<=Math.floor(Math.log10(byCompute[byCompute.length-1].compute));exponent++) {
      const x=view.x(worldForCompute(10 ** exponent));
      if(x<42||x>w-42) continue;
      ctx.strokeStyle="#f6e5c98c";ctx.lineWidth=1.5;
      ctx.beginPath();ctx.moveTo(x,47);ctx.lineTo(x,h-28);ctx.stroke();
      if(occupied.every(other=>Math.abs(x-other)>86)) {
        ctx.fillStyle="#fff4dc";ctx.font="700 12px Trebuchet MS, sans-serif";
        ctx.fillText("10"+superscript(exponent),x,h-10);
        occupied.push(x);
      }
    }
    for(let i=0;i<byCompute.length;i+=6) {
      const m=byCompute[i], x=view.x(targetFor(m));
      if(x<53||x>w-53||occupied.some(other=>Math.abs(x-other)<105)) continue;
      occupied.push(x);
      ctx.strokeStyle="#f6e5c96e";ctx.lineWidth=1;
      ctx.beginPath();ctx.moveTo(x,h-35);ctx.lineTo(x,h-27);ctx.stroke();
      ctx.fillStyle="#fff0d1";ctx.font="10px Trebuchet MS, sans-serif";
      ctx.fillText(computeTickLabel(m.compute),x,h-10);
    }
    // Preserve every record for the overview and counts; prioritize the strongest in the live race.
    const visible = visibleRunners(view);
    visible.sort((a,b)=>a.band-b.band || a.x-b.x);
    const highlighted=spotlightModelName&&spotlightMix>.08
      ?visible.find(r=>r.m.name===spotlightModelName):null;
    if(highlighted) visible.push(visible.splice(visible.indexOf(highlighted),1)[0]);
    ctx=runnerCtx;
    for(const r of visible) {
      const x=view.x(r.x), gy=runnerY(r);
      ellipse(x,gy+4,24*r.scale*figureBaseScale()*view.shrink,3,"#5b38266a");
      if(r===highlighted) spotlightMark(r,view);
      if(view.shrink<.32) miniFigure(r,x,gy,view.shrink);
      else figure(r,x,gy,view.shrink);
      if(r===highlighted) spotlightName(r,view);
    }
    ctx=trackCtx;
    if(leader&& !view.overview) {
      $("leaderCard").querySelector("span").textContent="CAMERA FOLLOWS";
      $("leaderCard").querySelector("strong").textContent=leader.m.name;
      $("leaderCard").querySelector("small").textContent=formatCompute(leader.m.compute);
    } else if(view.overview) {
      $("leaderCard").querySelector("span").textContent="FULL VIEW";
      $("leaderCard").querySelector("strong").textContent="The whole track";
      $("leaderCard").querySelector("small").textContent=valid.length+" models with compute records";
    }
    updateHover(view,visible);
  }
  function card(r) {
    selected=r;
    const m=r.m;
    const escape = s => String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
    const lines=[
      ["Release date",m.date],["Organization",(m.org||[]).join(", ")||"Not recorded"],
      ["Associated regions",(m.countries||[]).join(", ")||"Not recorded"],
      ["Domains",(m.domain||[]).join(", ")||"Not recorded"],
      ["Training compute",formatCompute(m.compute)],
      ["Parameters",m.params>0?format.format(m.params):"Not recorded"],
      ["Estimate confidence",m.confidence||"Not recorded"],
      ["Access",(m.access||[]).join(", ")||"Not recorded"],
      ["Frontier marker",m.frontier?"Yes":"No"]
    ];
    $("modelCardBody").innerHTML='<div class="eyebrow">MODEL DOSSIER / '+escape(r.costume.toUpperCase())+'</div><h3>'+escape(m.name)+'</h3><dl>'+
      lines.map(([k,v])=>'<dt>'+escape(k)+'</dt><dd>'+escape(v)+'</dd>').join("")+
      '</dl>'+(m.link&&/^https?:\/\//.test(m.link)?'<a href="'+escape(m.link)+'" target="_blank" rel="noopener">View source ↗</a>':"");
    $("modelCard").classList.remove("hidden");
  }
  canvas.addEventListener("pointermove", e => {
    const rect=canvas.getBoundingClientRect();
    pointer={x:e.clientX-rect.left,y:e.clientY-rect.top};
    pinnedHead=null;
    const view=viewState();
    updateHover(view,visibleRunners(view));
    canvas.style.cursor=hoveredId===null?"default":"help";
  });
  canvas.addEventListener("pointerleave", () => {
    pointer=null;
    if(!pinnedHead) {hoveredId=null;$("runnerTooltip").classList.add("hidden");}
  });
  canvas.addEventListener("click", e => {
    const rect=canvas.getBoundingClientRect(), x=e.clientX-rect.left,y=e.clientY-rect.top;
    const view=viewState();
    const visible=visibleRunners(view);
    const head=headAt(x,y,view,visible);
    if(head) {
      pinnedHead=head;
      updateHover(view,visible);
      $("modelCard").classList.add("hidden");
      return;
    }
    pinnedHead=null;
    $("runnerTooltip").classList.add("hidden");
    let nearest=null, dist=Infinity;
    for(const r of visible) {
      const rx=view.x(r.x),ry=runnerY(r)-48*r.scale*view.shrink;
      const d=Math.hypot((rx-x)*.8,ry-y);
      if(d<dist){dist=d;nearest=r;}
    }
    if(nearest&&dist<(view.overview?17:52)) card(nearest);
  });
  $("closeCard").addEventListener("click",()=>$("modelCard").classList.add("hidden"));
  $("playButton").addEventListener("click",()=>{
    if(mode==="complete") rebuild(start);
    running=!running;
    syncStoryPlayback();
    $("playButton").textContent=running?"Ⅱ":"▶";
    $("playButton").setAttribute("aria-label",running?"Pause":"Play");
  });
  $("restartButton").addEventListener("click",()=>{
    rebuild(start);running=true;syncStoryPlayback();$("playButton").textContent="Ⅱ";$("playButton").setAttribute("aria-label","Pause");
  });
  $("overviewButton").addEventListener("click",()=>{
    rebuild(end);beginOverview();running=true;
    syncStoryPlayback();
    $("playButton").textContent="Ⅱ";$("playButton").setAttribute("aria-label","Pause");
  });
  $("speedSelect").addEventListener("change",e=>speed=+e.target.value);
  slider.addEventListener("input",e=>{
    const at=start+(end-start)*(+e.target.value/1000);
    rebuild(at);running=false;syncStoryPlayback();$("playButton").textContent="▶";$("playButton").setAttribute("aria-label","Play");
  });
  window.addEventListener("resize",()=>{resize();updateLabels(true);draw();});
  resize();
  // Start just before the first runner reaches the canvas. Seeking intentionally reconstructs a snapshot.
  releaseUntil();
  showStory(storyBeats[nextStoryIndex++]);
  updateLabels(true);
  requestAnimationFrame(tick);
})();
