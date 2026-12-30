const byId = (id) => document.getElementById(id);
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
const shortDateFormat = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });
const weekdayFormat = new Intl.DateTimeFormat(undefined, { weekday: "short" });
const dayFormat = new Intl.DateTimeFormat(undefined, { day: "numeric" });
const heightFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
const signedHeightFormat = new Intl.NumberFormat(undefined, {
    maximumFractionDigits: 1,
    signDisplay: "exceptZero",
});
const isLiveServer = ["localhost", "127.0.0.1"].includes(location.hostname)
    && (location.port === "5500" || location.pathname.startsWith("/frontend/"));
const apiOrigin = isLiveServer ? `http://${location.hostname}:8000` : "";

async function fetchJson(path, payload) {
    const options = payload ? {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
    } : undefined;
    const response = await fetch(apiOrigin + path, options);
    if (!response.ok) throw new Error(`Request failed (${response.status})`);
    return response.json();
}

function formatDate(timestamp, formatter = dateFormat) {
    const date = new Date(timestamp?.replace(" ", "T") || "");
    return Number.isNaN(date.getTime()) ? "" : formatter.format(date);
}

function heightText(value) {
    return `${heightFormat.format(value)} cm`;
}

function bestHeight(history) {
    return history.reduce((best, jump) => Math.max(best, jump.height_cm), 0);
}

function percentOfBest(value, best) {
    return best > 0 ? Math.max(0, Math.min(100, Math.round(value / best * 100))) : null;
}

function changeText(latest, previous) {
    const change = Math.round((latest.height_cm - previous.height_cm) * 10) / 10;
    return `${signedHeightFormat.format(change)} cm`;
}

async function loadHistory() {
    try {
        const saved = await fetchJson("/api/history");
        const history = saved.filter((jump) => Number.isFinite(jump.height_cm));
        if (history.length) return { history, sample: false };
    } catch {
        // The static preview can still display the bundled data without FastAPI.
    }

    const response = await fetch("/data/athlete_results.csv");
    if (!response.ok) throw new Error("Sample history unavailable");
    const [header, ...lines] = (await response.text()).trim().split(/\r?\n/);
    const columns = header.split(",");
    const history = lines.filter(Boolean).map((line) => {
        const values = line.split(",");
        return Object.fromEntries(columns.map((key, index) => {
            const value = values[index]?.trim();
            return [key, key === "timestamp" ? value : value ? Number(value) : null];
        }));
    }).filter((jump) => Number.isFinite(jump.height_cm));
    return { history, sample: true };
}

async function initHome() {
    initCoach();
    const context = byId("latest-context");
    const recentStatus = byId("recent-status");

    try {
        const { history, sample } = await loadHistory();
        const latest = history.at(-1);
        if (!latest) {
            byId("home-title").textContent = "Your first jump";
            context.textContent = "Measure a jump to start tracking your progress.";
            recentStatus.textContent = "Your saved jumps will appear here.";
            return;
        }

        const best = bestHeight(history);
        if (sample) {
            byId("recent-title").textContent = "Sample jumps";
            byId("jump-selection-title").textContent = "Sample sessions";
            byId("home-best-label").textContent = "Best sample jump";
            byId("height-scale-label").textContent = "of sample best";
        }
        byId("home-best").textContent = heightText(best);
        byId("home-metrics").hidden = false;
        const strip = byId("jump-strip");

        function showJump(index) {
            const jump = history[index];
            const previous = history[index - 1];
            const date = formatDate(jump.timestamp) || "Date unavailable";
            const comparison = previous ? `${changeText(jump, previous)} vs. previous jump` : "First attempt";
            byId("home-title").textContent = sample ? "Sample jump"
                : index === history.length - 1 ? "Latest jump" : "Selected jump";
            byId("latest-height").firstElementChild.textContent = heightFormat.format(jump.height_cm);
            byId("latest-height").hidden = false;
            context.textContent = `${date} · ${comparison}`;
            const percent = percentOfBest(jump.height_cm, best);
            byId("height-scale").hidden = percent === null;
            if (percent !== null) {
                byId("height-scale-value").textContent = `${percent}%`;
                byId("scale-fill").style.setProperty("--fill", `${percent}%`);
            }

            const peakPower = Number.isFinite(jump.max_power_w);
            byId("power-tile").hidden = !peakPower;
            byId("estimated-power").textContent = peakPower ? `${heightFormat.format(jump.max_power_w)} W` : "";
            const relativePower = Number.isFinite(jump.power_to_mass);
            byId("relative-power-tile").hidden = !relativePower;
            byId("estimated-relative-power").textContent = relativePower ? `${heightFormat.format(jump.power_to_mass)} W/kg` : "";

            for (const button of strip.children) {
                button.setAttribute("aria-pressed", String(Number(button.dataset.jumpIndex) === index));
            }
        }

        for (let index = Math.max(0, history.length - 5); index < history.length; index++) {
            const jump = history[index];
            const button = document.createElement("button");
            const weekday = document.createElement("span");
            const day = document.createElement("strong");
            button.type = "button";
            button.dataset.jumpIndex = index;
            button.setAttribute("aria-label", `${formatDate(jump.timestamp) || `Jump ${index + 1}`}, ${heightText(jump.height_cm)}`);
            weekday.textContent = formatDate(jump.timestamp, weekdayFormat) || "Jump";
            day.textContent = formatDate(jump.timestamp, dayFormat) || index + 1;
            button.append(weekday, day);
            button.addEventListener("click", () => showJump(index));
            strip.append(button);
        }
        byId("jump-selection").hidden = false;
        showJump(history.length - 1);

        recentStatus.hidden = true;
        const recent = byId("recent-jumps");
        for (const jump of history.slice(-3).reverse()) {
            const row = document.createElement("li");
            const label = document.createElement("span");
            label.textContent = formatDate(jump.timestamp) || "Date unavailable";
            const value = document.createElement("strong");
            value.textContent = heightText(jump.height_cm);
            row.append(label, value);
            recent.append(row);
        }

    } catch {
        context.textContent = "Could not load your latest jump.";
        recentStatus.textContent = "Reload the page to try again.";
    }
}

function initCoach() {
    const coach = byId("coach");
    const form = byId("chat-form");
    const input = byId("chat-input");
    const send = form.querySelector("button");
    const status = byId("chat-status");
    let pending = false;
    let welcomeLoaded = false;

    async function greet() {
        if (!coach.open || welcomeLoaded || pending) return;
        pending = true;
        send.disabled = true;
        status.textContent = "Connecting to the coach…";

        try {
            const { reply } = await fetchJson("/api/chat/start");
            if (typeof reply !== "string" || !reply.trim()) throw new Error("Empty reply");
            appendChat("Coach", reply);
            welcomeLoaded = true;
            status.textContent = "";
        } catch {
            status.textContent = "Could not connect. You can still try sending a message.";
        } finally {
            send.disabled = false;
            pending = false;
        }
    }

    coach.addEventListener("toggle", greet);
    const wide = window.matchMedia("(min-width: 48rem)");
    const layoutCoach = () => { coach.open = wide.matches; };
    wide.addEventListener("change", layoutCoach);
    layoutCoach();
    greet();

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const message = input.value.trim();
        if (!message || pending) return;

        pending = true;
        send.disabled = true;
        input.value = "";
        appendChat("You", message);
        status.textContent = "Waiting for the coach…";

        try {
            const { reply } = await fetchJson("/api/chat/message", { message });
            if (typeof reply !== "string" || !reply.trim()) throw new Error("Empty reply");
            appendChat("Coach", reply);
            welcomeLoaded = true;
            status.textContent = "";
        } catch {
            status.textContent = "Message not answered. Try sending it again.";
            if (!input.value) input.value = message;
        } finally {
            send.disabled = false;
            pending = false;
        }
    });
}

function appendChat(sender, message) {
    const box = byId("chat-box");
    const row = document.createElement("p");
    row.className = sender === "You" ? "chat-message is-user" : "chat-message";
    const label = document.createElement("strong");
    label.textContent = `${sender}: `;
    row.append(label, document.createTextNode(message));
    box.append(row);
    box.scrollTop = box.scrollHeight;
}

async function initRecords() {
    const status = byId("trend-status");
    try {
        const { history, sample } = await loadHistory();
        if (!history.length) {
            status.textContent = "Measure your first jump to start your history.";
            return;
        }

        const latest = history.at(-1);
        const best = bestHeight(history);
        const percent = percentOfBest(latest.height_cm, best);
        byId("record-best").textContent = heightText(best);
        byId("record-latest").textContent = heightText(latest.height_cm);
        byId("gauge-value").textContent = percent === null ? "—" : `${percent}%`;
        byId("gauge-arc").style.setProperty("--arc", `${(percent ?? 0) * 1.8}deg`);
        if (sample) {
            byId("comparison-title").textContent = "Latest vs. sample best";
            byId("record-best-label").textContent = "Best sample jump";
            byId("gauge-caption").textContent = "of sample best";
            byId("history-title").textContent = "Sample jump history";
        }
        byId("record-stats").hidden = false;
        status.textContent = sample
            ? `Sample data · ${history.length} example jumps`
            : history.length === 1
            ? "One recorded jump. Add another to compare your results."
            : `${history.length} recorded jumps · ${changeText(latest, history[0])} since the first`;

        const list = byId("record-list");
        for (let index = history.length - 1; index >= 0; index--) {
            const jump = history[index];
            const previous = history[index - 1];
            const item = document.createElement("li");
            const row = document.createElement("div");
            row.className = "record-row";
            const date = document.createElement("span");
            date.textContent = formatDate(jump.timestamp) || "Date unavailable";
            const height = document.createElement("strong");
            height.textContent = heightText(jump.height_cm);
            const change = document.createElement("span");
            change.textContent = previous ? changeText(jump, previous) : "—";
            change.setAttribute("aria-label", previous ? `${change.textContent} from previous jump` : "No previous jump");
            row.append(date, height, change);
            item.append(row);

            if (Number.isFinite(jump.max_power_w)) {
                const detail = document.createElement("details");
                detail.className = "record-detail";
                const summary = document.createElement("summary");
                summary.textContent = "Estimated metrics";
                const power = document.createElement("p");
                power.textContent = `Estimated peak power: ${heightFormat.format(jump.max_power_w)} W`;
                detail.append(summary, power);
                item.append(detail);
            }
            list.append(item);
        }

        byId("record-list-card").hidden = false;
        drawActivity(history);
        const range = byId("trend-range");
        if (typeof Chart === "function") {
            range.hidden = history.length <= 5;
            range.querySelector('[value="10"]').hidden = history.length <= 10;
            let chart = drawTrend(history);
            range.addEventListener("change", () => {
                chart?.destroy();
                chart = drawTrend(range.value === "all" ? history : history.slice(-Number(range.value)));
            });
        }
    } catch {
        status.textContent = "Could not load records. Reload the page to try again.";
    }
}

function drawActivity(history) {
    const counts = new Map();
    let lastDay;
    for (const jump of history) {
        const date = new Date(jump.timestamp?.replace(" ", "T") || "");
        if (Number.isNaN(date.getTime())) continue;
        const key = date.toDateString();
        counts.set(key, (counts.get(key) ?? 0) + 1);
        if (!lastDay || date > lastDay) lastDay = date;
    }
    if (!lastDay) return;

    const days = byId("activity-grid");
    const start = new Date(lastDay);
    start.setDate(start.getDate() - 27);
    let activeDays = 0;
    for (let offset = 0; offset < 28; offset++) {
        const date = new Date(start);
        date.setDate(start.getDate() + offset);
        const count = counts.get(date.toDateString()) ?? 0;
        if (count) activeDays++;
        const cell = document.createElement("div");
        const label = `${dateFormat.format(date)}: ${count} ${count === 1 ? "jump" : "jumps"}`;
        cell.setAttribute("role", "listitem");
        cell.setAttribute("aria-label", label);
        cell.title = label;
        cell.dataset.level = Math.min(count, 3);
        if (count) cell.textContent = count;
        days.append(cell);
    }
    byId("activity-count").textContent = `${activeDays} active ${activeDays === 1 ? "day" : "days"}`;
    byId("activity-period").textContent = `${shortDateFormat.format(start)} – ${dateFormat.format(lastDay)}`;
    byId("activity-card").hidden = false;
}

function drawTrend(history) {
    if (typeof Chart !== "function") return;

    const plot = byId("trend-plot");
    plot.hidden = false;
    try {
        const ctx = byId("trend-chart").getContext("2d");
        const gradient = ctx.createLinearGradient(0, 0, 0, plot.clientHeight);
        gradient.addColorStop(0, "#a76df08c");
        gradient.addColorStop(1, "#a76df000");
        return new Chart(ctx, {
            type: "line",
            data: {
                labels: history.map((jump, index) => formatDate(jump.timestamp, shortDateFormat) || `Jump ${index + 1}`),
                datasets: [{
                    label: "Jump height (cm)",
                    data: history.map((jump) => jump.height_cm),
                    backgroundColor: gradient,
                    borderColor: "#c499ff",
                    borderWidth: 3,
                    pointRadius: history.length > 35 ? 2 : 4,
                    pointHoverRadius: 6,
                    pointBackgroundColor: "#f1dcff",
                    pointBorderColor: "#8046cd",
                    fill: true,
                }],
            },
            options: {
                animation: false,
                maintainAspectRatio: false,
                interaction: { mode: "index", intersect: false },
                plugins: { legend: { display: false } },
                scales: {
                    x: { grid: { display: false }, ticks: { color: "#c9b8dd", maxTicksLimit: 8 } },
                    y: { grace: "10%", grid: { color: "#d9b5ff25" }, ticks: { color: "#c9b8dd", callback: (value) => `${value} cm` } },
                },
            },
        });
    } catch {
        plot.hidden = true;
    }
}

function initMeasure() {
    const video = byId("webcam");
    const canvas = byId("webcam-canvas");
    const context = canvas.getContext("2d");
    const preview = byId("camera-placeholder");
    const cameraButton = byId("camera-button");
    const record = byId("record-button");
    const recordLabel = byId("record-label");
    const status = byId("capture-status");
    const cameraRate = byId("camera-rate");
    const overlay = byId("countdown-overlay");
    const result = byId("capture-result");
    const dialog = byId("profile-dialog");
    const form = byId("profile-form");
    const profileStatus = byId("profile-status");
    const profileSave = form.querySelector('[type="submit"]');
    let stream;
    let pose;
    let frameRequest;
    let timer;
    let phase = "off";
    let hasProfile = false;
    let hasPose = false;
    let recording;
    let firstFrameTime;
    let lastFrameTime;
    let poseInFlight = false;

    function updateStatus(message) {
        if (status.textContent !== message) status.textContent = message;
    }

    function cancelFrame() {
        if (typeof video.cancelVideoFrameCallback === "function") video.cancelVideoFrameCallback(frameRequest);
        else cancelAnimationFrame(frameRequest);
    }

    function stopCamera() {
        phase = "off";
        clearTimeout(timer);
        cancelFrame();
        stream?.getTracks().forEach((track) => track.stop());
        stream = undefined;
        video.srcObject = null;
        hasPose = false;
        record.disabled = true;
        recordLabel.textContent = "Start countdown";
        overlay.hidden = true;
        preview.hidden = false;
        cameraRate.hidden = true;
    }

    function cameraFailed(message) {
        stopCamera();
        cameraButton.disabled = false;
        cameraButton.textContent = "Retry camera";
        updateStatus(message);
    }

    function scheduleFrame() {
        if (typeof video.requestVideoFrameCallback === "function") {
            frameRequest = video.requestVideoFrameCallback((_, metadata) => processFrame(metadata.mediaTime));
        } else {
            frameRequest = requestAnimationFrame(() => processFrame(video.currentTime));
        }
    }

    async function processFrame(frameTime) {
        if (!stream) return;
        if (poseInFlight || video.readyState < 2 || frameTime === lastFrameTime) {
            scheduleFrame();
            return;
        }

        const activeStream = stream;
        lastFrameTime = frameTime;
        poseInFlight = true;
        try {
            await pose.send({ image: video });
            if (stream === activeStream) scheduleFrame();
        } catch {
            if (stream === activeStream) cameraFailed("Pose tracking is unavailable. Try restarting the camera.");
        } finally {
            poseInFlight = false;
        }
    }

    cameraButton.addEventListener("click", async () => {
        cameraButton.disabled = true;
        updateStatus("Starting camera…");

        try {
            if (typeof Pose !== "function") throw new Error("Pose model unavailable");
            stream = await navigator.mediaDevices.getUserMedia({
                video: { width: 640, height: 480, frameRate: { ideal: 60 } },
                audio: false,
            });
            const track = stream.getVideoTracks()[0];
            track.addEventListener("ended", () => {
                cameraFailed("Camera disconnected. Reconnect it and try again.");
            });
            video.srcObject = stream;
            await video.play();
            const ratio = `${video.videoWidth} / ${video.videoHeight}`;
            video.parentElement.style.setProperty("--preview-ratio", ratio);
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;

            if (!pose) {
                pose = new Pose({ locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/pose/${file}` });
                pose.setOptions({ modelComplexity: 1, smoothLandmarks: true, minDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
                pose.onResults(onPoseResults);
            }

            preview.hidden = true;
            phase = "ready";
            lastFrameTime = undefined;
            const fps = track.getSettings().frameRate;
            cameraRate.textContent = Number.isFinite(fps) && fps > 0
                ? `Camera setting: ${heightFormat.format(fps)} fps (60 requested)`
                : "60 fps requested · Camera rate not reported";
            cameraRate.hidden = false;
            updateStatus("Camera ready. Step back until both feet are in view.");
            scheduleFrame();
        } catch (error) {
            const message = error.name === "NotAllowedError"
                ? "Camera access denied. Allow access in your browser and try again."
                : "Camera unavailable. Check that it’s connected and try again.";
            cameraFailed(message);
        } finally {
            cameraButton.disabled = false;
        }
    });

    function onPoseResults({ poseLandmarks: landmarks }) {
        if (!stream) return;
        context.clearRect(0, 0, canvas.width, canvas.height);
        if (landmarks) drawPose(context, canvas, landmarks);

        const previouslyVisible = hasPose;
        hasPose = Boolean(landmarks && [23, 24, 27, 28].every((index) => {
            const landmark = landmarks[index];
            return landmark && landmark.visibility >= 0.5
                && landmark.x > 0 && landmark.x < 1 && landmark.y > 0 && landmark.y < 1;
        }));

        if (phase === "ready" && hasPose !== previouslyVisible) {
            record.disabled = !hasPose;
            updateStatus(hasPose ? "Ready to record" : "Step back until both feet are in view.");
        }

        if (phase === "recording" && hasPose) {
            firstFrameTime ??= lastFrameTime;
            recording.hip_y.push((landmarks[23].y + landmarks[24].y) / 2);
            recording.l_ankle_y.push(landmarks[27].y);
            recording.r_ankle_y.push(landmarks[28].y);
            recording.times.push(lastFrameTime - firstFrameTime);
        }
    }

    record.addEventListener("click", async () => {
        if (phase !== "ready" || !hasPose) return;

        if (!hasProfile) {
            phase = "profile";
            record.disabled = true;
            updateStatus("Checking your athlete profile…");
            try {
                const { profile } = await fetchJson("/api/profile");
                hasProfile = profile?.height_cm > 0 && profile?.weight_kg > 0;
                if (phase !== "profile") return;
                if (!hasProfile) {
                    profileStatus.textContent = "";
                    dialog.showModal();
                    return;
                }
            } catch {
                if (phase === "profile") resetCapture("Could not check your profile. Try again.");
                return;
            }
            phase = "ready";
        }

        if (hasPose) startCountdown();
        else resetCapture("Step back until both feet are in view.");
    });

    byId("profile-cancel").addEventListener("click", () => dialog.close());
    dialog.addEventListener("close", () => {
        if (phase === "profile") resetCapture(hasProfile ? "Profile saved. Start the countdown when ready." : "Set up your profile before recording.");
    });

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const fields = new FormData(form);
        const name = String(fields.get("name")).trim();
        profileSave.disabled = true;
        profileStatus.textContent = "";

        try {
            const { success } = await fetchJson("/api/profile", {
                ...(name ? { name } : {}),
                height_cm: Number(fields.get("height_cm")),
                weight_kg: Number(fields.get("weight_kg")),
            });
            if (!success) throw new Error("Profile not saved");
            hasProfile = true;
            if (dialog.open) dialog.close();
        } catch {
            profileStatus.textContent = "Could not save your profile. Try again.";
        } finally {
            profileSave.disabled = false;
        }
    });

    function startCountdown() {
        phase = "countdown";
        record.disabled = true;
        result.hidden = true;
        overlay.hidden = false;

        function tick(count) {
            if (count === 0) {
                if (!hasPose) {
                    resetCapture("Both feet must be visible. Reframe and try again.");
                    return;
                }
                phase = "recording";
                firstFrameTime = undefined;
                recording = { hip_y: [], l_ankle_y: [], r_ankle_y: [], times: [] };
                recordLabel.textContent = "Recording";
                overlay.textContent = "Jump!";
                updateStatus("Recording. Jump now.");
                timer = setTimeout(finishRecording, 4500);
                return;
            }

            overlay.textContent = String(count);
            updateStatus(`Starting in ${count}`);
            timer = setTimeout(() => tick(count - 1), 1000);
        }

        tick(3);
    }

    async function finishRecording() {
        phase = "saving";
        overlay.hidden = true;
        recordLabel.textContent = "Analyzing";
        updateStatus("Analyzing your jump…");

        if (recording.times.length < 5) {
            resetCapture("Not enough visible frames. Reframe and try again.");
            return;
        }

        try {
            const { metrics, measurement } = await fetchJson("/api/analyze_data", recording);
            const saved = metrics?.[0];
            const jump = saved || measurement;
            if (!Number.isFinite(jump?.height_cm)) throw new Error("No measurement returned");

            byId("result-height").textContent = heightText(jump.height_cm);
            byId("result-status").textContent = saved ? "Saved. Your latest reading is on Home." : "Not saved. Try another capture.";
            byId("result-home").hidden = !saved;
            result.hidden = false;
            byId("result-title").focus();
            resetCapture(saved ? "Jump saved" : "Result not saved");
        } catch {
            resetCapture("Could not confirm the jump result. Check Records before retrying.");
        }
    }

    function resetCapture(message) {
        if (phase !== "off") phase = "ready";
        overlay.hidden = true;
        record.disabled = !stream || !hasPose;
        recordLabel.textContent = result.hidden ? "Start countdown" : "Record another jump";
        updateStatus(message);
    }

    window.addEventListener("pagehide", stopCamera);
}

function drawPose(context, canvas, landmarks) {
    context.strokeStyle = "#f8fafc";
    context.lineWidth = 3;
    context.beginPath();
    for (const [from, to] of POSE_CONNECTIONS) {
        const start = landmarks[from];
        const end = landmarks[to];
        if (start.visibility < 0.5 || end.visibility < 0.5) continue;
        context.moveTo(start.x * canvas.width, start.y * canvas.height);
        context.lineTo(end.x * canvas.width, end.y * canvas.height);
    }
    context.stroke();

    context.fillStyle = "#34d399";
    for (const landmark of landmarks) {
        if (landmark.visibility < 0.5) continue;
        context.beginPath();
        context.arc(landmark.x * canvas.width, landmark.y * canvas.height, 3, 0, 2 * Math.PI);
        context.fill();
    }
}

switch (document.body.dataset.page) {
    case "home": initHome(); break;
    case "records": initRecords(); break;
    case "measure": initMeasure(); break;
}
