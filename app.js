// --- 1. GLOBAL STATE & DATA STORAGE ---
const STORAGE_KEY = '225_app_data';

let state = {
    settings: { unit: 'lbs', barWeight: 45, ormModel: 'epley' },
    days: [],      // e.g., [{id: 1, name: 'Push', exercises: ['Bench Press']}]
    logs: {},      // e.g., {'Bench Press': [{date: '2026-07-08', sets: [{w: 225, r: 5}], note: ''}]}
    targets: {}    // e.g., {'Bench Press': 250}
};

function loadData() {
    const data = localStorage.getItem(STORAGE_KEY);
    if (data) {
        try {
            const parsed = JSON.parse(data);
            state = { ...state, ...parsed }; // Merge to prevent missing keys on updates
        } catch (e) {
            console.error("Data corruption detected. Initializing clean state.");
        }
    }
}

function saveData() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

// --- 2. CORE LOGIC (1RM Math & Formatting) ---
function calculate1RM(weight, reps) {
    weight = parseFloat(weight);
    reps = parseInt(reps);
    if (!weight || !reps || reps <= 0) return 0;
    if (reps === 1) return weight;

    if (state.settings.ormModel === 'epley') {
        return weight * (1 + (reps / 30));
    } else { // Brzycki
        return weight * (36 / (37 - reps));
    }
}

function formatWeight(w) {
    return `${w} ${state.settings.unit}`;
}

// --- 3. UI RENDERING & NAVIGATION ---
document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
        document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
        
        e.target.classList.add('active');
        const targetView = e.target.getAttribute('data-target');
        document.getElementById(targetView).classList.add('active');
        
        refreshActiveView(targetView);
    });
});

function refreshActiveView(viewId) {
    if (viewId === 'tab-workouts') renderWorkoutsView();
    if (viewId === 'tab-orms') render1RMsView();
    if (viewId === 'tab-settings') renderSettings();
}

// --- TAB 1: WORKOUTS ---
let currentDayId = null;
let currentExercise = null;

function renderWorkoutsView() {
    const container = document.getElementById('workouts-container');
    
    if (currentExercise) {
        renderLoggingInterface(container);
        return;
    }
    
    if (currentDayId) {
        renderDayExercises(container);
        return;
    }

    // Render Days List
    let html = `<h2>Your Splits</h2>`;
    state.days.forEach(day => {
        html += `<div class="card" onclick="openDay(${day.id})"><h3>${day.name}</h3></div>`;
    });
    html += `
        <div class="card">
            <input type="text" id="new-day-name" placeholder="New Day Name (e.g. Pull)">
            <button class="btn btn-small" onclick="addDay()">+ Add Day</button>
        </div>
    `;
    container.innerHTML = html;
}

function renderDayExercises(container) {
    const day = state.days.find(d => d.id === currentDayId);
    let html = `<button class="btn btn-outline btn-small" onclick="backToDays()">&larr; Back to Days</button>`;
    html += `<h2 style="margin-top:1rem;">${day.name}</h2>`;
    
    day.exercises.forEach(ex => {
        html += `<div class="card" onclick="openExercise('${ex}')"><h3>${ex}</h3></div>`;
    });

    html += `
        <div class="card">
            <input type="text" id="new-ex-name" placeholder="Exercise Name">
            <button class="btn btn-small" onclick="addExercise()">+ Add Exercise</button>
        </div>
    `;
    container.innerHTML = html;
}

function renderLoggingInterface(container) {
    const history = state.logs[currentExercise] || [];
    const lastSession = history.length > 0 ? history[history.length - 1] : null;

    let html = `<button class="btn btn-outline btn-small" onclick="backToDayExercises()">&larr; Back to ${state.days.find(d=>d.id===currentDayId).name}</button>`;
    html += `<h2 style="margin-top:1rem;">${currentExercise}</h2>`;

    // PROGRESSIVE OVERLOAD MECHANIC: Show previous session prominently
    if (lastSession) {
        html += `
        <div class="historical-log">
            <strong>Last Session: ${lastSession.date}</strong>
            ${lastSession.sets.map((s, i) => `Set ${i+1}: ${formatWeight(s.w)} x ${s.r} reps`).join('<br>')}
            ${lastSession.note ? `<br><em>Note: ${lastSession.note}</em>` : ''}
        </div>`;
    } else {
        html += `<div class="historical-log">No previous data. Set the baseline!</div>`;
    }

    html += `
        <div class="card">
            <h3>Log Current Session</h3>
            <div id="set-inputs-container">
                <div class="set-row">
                    <span>Set 1</span>
                    <input type="number" class="w-input" placeholder="Weight">
                    <input type="number" class="r-input" placeholder="Reps">
                    <span class="est-orm"></span>
                </div>
            </div>
            <button class="btn btn-outline btn-small" onclick="addSetRow()">+ Add Set Field</button>
            <textarea id="session-note" placeholder="Session Notes..." rows="2" style="margin-top:1rem;"></textarea>
            <button class="btn" onclick="saveSession()">Save Session</button>
        </div>
    `;
    container.innerHTML = html;
    attach1RMListeners();
}

// Workout Action Handlers (Global scope for onclick)
window.openDay = (id) => { currentDayId = id; renderWorkoutsView(); };
window.backToDays = () => { currentDayId = null; renderWorkoutsView(); };
window.addDay = () => {
    const input = document.getElementById('new-day-name');
    if(input.value.trim()) {
        state.days.push({ id: Date.now(), name: input.value.trim(), exercises: [] });
        saveData(); renderWorkoutsView();
    }
};
window.openExercise = (ex) => { currentExercise = ex; renderWorkoutsView(); };
window.backToDayExercises = () => { currentExercise = null; renderWorkoutsView(); };
window.addExercise = () => {
    const input = document.getElementById('new-ex-name');
    const name = input.value.trim();
    if(name) {
        const day = state.days.find(d => d.id === currentDayId);
        if(!day.exercises.includes(name)) day.exercises.push(name);
        if(!state.logs[name]) state.logs[name] = [];
        saveData(); renderWorkoutsView();
    }
};

window.addSetRow = () => {
    const container = document.getElementById('set-inputs-container');
    const count = container.children.length + 1;
    const div = document.createElement('div');
    div.className = 'set-row';
    div.innerHTML = `
        <span>Set ${count}</span>
        <input type="number" class="w-input" placeholder="Weight">
        <input type="number" class="r-input" placeholder="Reps">
        <span class="est-orm"></span>
    `;
    container.appendChild(div);
    attach1RMListeners();
};

function attach1RMListeners() {
    document.querySelectorAll('.set-row').forEach(row => {
        const wInput = row.querySelector('.w-input');
        const rInput = row.querySelector('.r-input');
        const estDisplay = row.querySelector('.est-orm');
        
        const updateEst = () => {
            const orm = Math.round(calculate1RM(wInput.value, rInput.value));
            estDisplay.innerText = orm > 0 ? `~${orm}` : '';
        };
        wInput.addEventListener('input', updateEst);
        rInput.addEventListener('input', updateEst);
    });
}

window.saveSession = () => {
    const sets = [];
    document.querySelectorAll('.set-row').forEach(row => {
        const w = parseFloat(row.querySelector('.w-input').value);
        const r = parseInt(row.querySelector('.r-input').value);
        if (w > 0 && r > 0) sets.push({ w, r });
    });
    
    if (sets.length === 0) return alert("Enter at least one valid set.");
    
    const note = document.getElementById('session-note').value;
    const date = new Date().toISOString().split('T')[0];

    if(!state.logs[currentExercise]) state.logs[currentExercise] = [];
    state.logs[currentExercise].push({ date, sets, note });
    
    saveData();
    backToDayExercises();
};

// --- TAB 2: 1RMs ---
function render1RMsView() {
    const container = document.getElementById('orms-container');
    
    // Extract unique exercises across all days
    const allEx = new Set();
    state.days.forEach(d => d.exercises.forEach(e => allEx.add(e)));

    let html = `<div class="card" style="padding:0; overflow-x:auto;">
        <table class="table-orms">
            <thead>
                <tr>
                    <th>Exercise</th>
                    <th>Est. Max</th>
                    <th>Target</th>
                </tr>
            </thead>
            <tbody>
    `;

    allEx.forEach(ex => {
        // Calculate historical highest 1RM
        let highest = 0;
        if(state.logs[ex]) {
            state.logs[ex].forEach(session => {
                session.sets.forEach(set => {
                    const est = calculate1RM(set.w, set.r);
                    if (est > highest) highest = est;
                });
            });
        }
        
        const target = state.targets[ex] || '';
        
        html += `
            <tr>
                <td><strong>${ex}</strong></td>
                <td>${highest > 0 ? Math.round(highest) : '-'}</td>
                <td>
                    <input type="number" style="margin:0; padding:0.4rem; width:80px;" 
                           value="${target}" placeholder="Target"
                           onblur="updateTarget('${ex}', this.value)">
                </td>
            </tr>
        `;
    });

    html += `</tbody></table></div>`;
    container.innerHTML = html;
}

window.updateTarget = (ex, val) => {
    if (val) state.targets[ex] = parseFloat(val);
    else delete state.targets[ex];
    saveData();
};

// --- TAB 3: PLATE CALC ---
document.getElementById('btn-calculate').addEventListener('click', () => {
    const plateWeight = parseFloat(document.getElementById('calc-plate-weight').value);
    const bar = parseFloat(state.settings.barWeight);
    
    if (!isNaN(plateWeight)) {
        const total = (plateWeight * 2) + bar;
        document.getElementById('calc-result').innerText = formatWeight(total);
    }
});

// --- TAB 4: SETTINGS & EXPORT/IMPORT ---
function renderSettings() {
    document.getElementById('set-unit').value = state.settings.unit;
    document.getElementById('set-bar-weight').value = state.settings.barWeight;
    document.getElementById('set-orm-model').value = state.settings.ormModel;
}

// Bind Settings changes to state
['set-unit', 'set-bar-weight', 'set-orm-model'].forEach(id => {
    document.getElementById(id).addEventListener('change', (e) => {
        const key = id.replace('set-', '');
        // Convert dash-case to camelCase
        const stateKey = key.replace(/-([a-z])/g, g => g[1].toUpperCase()); 
        state.settings[stateKey] = e.target.value;
        saveData();
    });
});

// JSON Export
document.getElementById('btn-export').addEventListener('click', () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(state));
    const dlAnchorElem = document.createElement('a');
    dlAnchorElem.setAttribute("href", dataStr);
    dlAnchorElem.setAttribute("download", `225_backup_${new Date().toISOString().split('T')[0]}.json`);
    dlAnchorElem.click();
});

// JSON Import
document.getElementById('btn-import').addEventListener('click', () => {
    document.getElementById('file-import').click();
});

document.getElementById('file-import').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = function(event) {
        try {
            const importedState = JSON.parse(event.target.result);
            if(importedState.settings && importedState.days) {
                state = importedState;
                saveData();
                alert("Data imported successfully!");
                renderSettings();
            } else {
                alert("Invalid JSON format.");
            }
        } catch (err) {
            alert("Error reading file.");
        }
    };
    reader.readAsText(file);
});

// --- INIT ---
loadData();
renderWorkoutsView();