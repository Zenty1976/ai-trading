let currentConfig = null;

async function loadConfig() {
    try {
        const response = await fetch('/api/config');
        const config = await response.json();
        currentConfig = config;
        populateForm(config);
    } catch (error) {
        console.error('Error loading config:', error);
        showMessage('Fejl ved indlæsning af konfiguration', 'error');
    }
}

function populateForm(config) {
    document.getElementById('initDate').value = config.date_range.init_date;
    document.getElementById('endDate').value = config.date_range.end_date;
    
    document.getElementById('initialCash').value = config.agent_config.initial_cash;
    document.getElementById('maxSteps').value = config.agent_config.max_steps;
    document.getElementById('maxRetries').value = config.agent_config.max_retries;
    document.getElementById('baseDelay').value = config.agent_config.base_delay;
    
    populateModels(config.models);
}

function populateModels(models) {
    const container = document.getElementById('modelsContainer');
    container.innerHTML = '';
    
    models.forEach((model, index) => {
        const modelCard = document.createElement('div');
        modelCard.className = 'model-card';
        
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.id = `model-${index}`;
        checkbox.checked = model.enabled;
        checkbox.className = 'model-checkbox';
        
        const label = document.createElement('label');
        label.htmlFor = `model-${index}`;
        label.className = 'model-label';
        
        const nameSpan = document.createElement('span');
        nameSpan.className = 'model-name';
        nameSpan.textContent = model.name;
        
        const statusSpan = document.createElement('span');
        statusSpan.className = `model-status ${model.enabled ? 'enabled' : 'disabled'}`;
        statusSpan.textContent = model.enabled ? 'Aktiv' : 'Inaktiv';
        
        label.appendChild(checkbox);
        label.appendChild(nameSpan);
        label.appendChild(statusSpan);
        
        modelCard.appendChild(label);
        container.appendChild(modelCard);
    });
}

async function saveConfig() {
    try {
        const newConfig = {
            ...currentConfig,
            date_range: {
                init_date: document.getElementById('initDate').value,
                end_date: document.getElementById('endDate').value
            },
            agent_config: {
                max_steps: parseInt(document.getElementById('maxSteps').value),
                max_retries: parseInt(document.getElementById('maxRetries').value),
                base_delay: parseFloat(document.getElementById('baseDelay').value),
                initial_cash: parseFloat(document.getElementById('initialCash').value)
            },
            models: currentConfig.models.map((model, index) => ({
                ...model,
                enabled: document.getElementById(`model-${index}`).checked
            }))
        };
        
        const response = await fetch('/api/save-config', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(newConfig)
        });
        
        const result = await response.json();
        
        if (result.success) {
            showMessage('✅ Indstillinger gemt med succes!', 'success');
            currentConfig = newConfig;
        } else {
            showMessage('❌ Fejl ved lagring: ' + result.error, 'error');
        }
    } catch (error) {
        console.error('Error saving config:', error);
        showMessage('❌ Fejl ved lagring af konfiguration', 'error');
    }
}

function showMessage(message, type) {
    const messageEl = document.getElementById('saveMessage');
    messageEl.textContent = message;
    messageEl.className = `save-message ${type}`;
    messageEl.style.display = 'block';
    
    setTimeout(() => {
        messageEl.style.display = 'none';
    }, 5000);
}

document.getElementById('saveBtn').addEventListener('click', saveConfig);

document.getElementById('resetBtn').addEventListener('click', () => {
    if (confirm('Er du sikker på at du vil nulstille alle ændringer?')) {
        loadConfig();
        showMessage('Indstillinger nulstillet', 'info');
    }
});

loadConfig();
