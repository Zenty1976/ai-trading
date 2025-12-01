let currentConfig = null;

async function loadConfig() {
    try {
        const response = await fetch('/api/config');
        const config = await response.json();
        currentConfig = config;
        populateForm(config);
    } catch (error) {
        console.error('Error loading config:', error);
        showMessage('Error loading configuration', 'error');
    }
}

function populateForm(config) {
    document.getElementById('initDate').value = config.date_range.init_date;
    document.getElementById('endDate').value = config.date_range.end_date;
    
    document.getElementById('agentType').value = config.agent_type || 'BaseAgent';
    document.getElementById('stockDataProvider').value = config.stock_data_provider || 'alpaca';
    document.getElementById('logPath').value = config.log_config.log_path || './data/agent_data';
    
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
        statusSpan.textContent = model.enabled ? 'Active' : 'Inactive';
        
        label.appendChild(checkbox);
        label.appendChild(nameSpan);
        label.appendChild(statusSpan);
        
        modelCard.appendChild(label);
        container.appendChild(modelCard);
    });
}

function validateForm() {
    const initDate = document.getElementById('initDate').value;
    const endDate = document.getElementById('endDate').value;
    const initialCash = parseFloat(document.getElementById('initialCash').value);
    const maxSteps = parseInt(document.getElementById('maxSteps').value);
    const maxRetries = parseInt(document.getElementById('maxRetries').value);
    const baseDelay = parseFloat(document.getElementById('baseDelay').value);
    const agentType = document.getElementById('agentType').value.trim();
    const logPath = document.getElementById('logPath').value.trim();
    
    if (!initDate || !endDate) {
        return 'Dates cannot be empty';
    }
    
    if (new Date(initDate) >= new Date(endDate)) {
        return 'Start date must be before end date';
    }
    
    if (!agentType) {
        return 'Agent type cannot be empty';
    }
    
    if (!logPath) {
        return 'Log path cannot be empty';
    }
    
    if (isNaN(initialCash) || initialCash < 0) {
        return 'Initial cash must be a positive number';
    }
    
    if (isNaN(maxSteps) || maxSteps < 1 || maxSteps > 100) {
        return 'Max steps must be between 1 and 100';
    }
    
    if (isNaN(maxRetries) || maxRetries < 0 || maxRetries > 10) {
        return 'Max retries must be between 0 and 10';
    }
    
    if (isNaN(baseDelay) || baseDelay < 0) {
        return 'Base delay must be a positive number';
    }
    
    return null;
}

async function saveConfig() {
    try {
        const validationError = validateForm();
        if (validationError) {
            showMessage('❌ ' + validationError, 'error');
            return;
        }
        
        const newConfig = {
            ...currentConfig,
            agent_type: document.getElementById('agentType').value.trim(),
            stock_data_provider: document.getElementById('stockDataProvider').value,
            date_range: {
                ...currentConfig.date_range,
                init_date: document.getElementById('initDate').value,
                end_date: document.getElementById('endDate').value
            },
            models: currentConfig.models.map((model, index) => ({
                ...model,
                enabled: document.getElementById(`model-${index}`).checked
            })),
            agent_config: {
                ...currentConfig.agent_config,
                max_steps: parseInt(document.getElementById('maxSteps').value),
                max_retries: parseInt(document.getElementById('maxRetries').value),
                base_delay: parseFloat(document.getElementById('baseDelay').value),
                initial_cash: parseFloat(document.getElementById('initialCash').value)
            },
            log_config: {
                ...currentConfig.log_config,
                log_path: document.getElementById('logPath').value.trim()
            }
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
            showMessage('✅ Settings saved successfully!', 'success');
            currentConfig = newConfig;
        } else {
            showMessage('❌ Save error: ' + result.error, 'error');
        }
    } catch (error) {
        console.error('Error saving config:', error);
        showMessage('❌ Error saving configuration', 'error');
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
    if (confirm('Are you sure you want to reset all changes?')) {
        loadConfig();
        showMessage('Settings reset', 'info');
    }
});

// Clear all data functionality
const clearAllDataBtn = document.getElementById('clearAllDataBtn');
const confirmDialog = document.getElementById('confirmDialog');
const confirmInput = document.getElementById('confirmInput');
const confirmDeleteBtn = document.getElementById('confirmDeleteBtn');
const cancelBtn = document.getElementById('cancelBtn');

// Show confirmation dialog
clearAllDataBtn.addEventListener('click', () => {
    confirmDialog.style.display = 'flex';
    confirmInput.value = '';
    confirmDeleteBtn.disabled = true;
    confirmInput.focus();
});

// Enable delete button when user types "DELETE"
confirmInput.addEventListener('input', (e) => {
    const value = e.target.value.trim();
    confirmDeleteBtn.disabled = value !== 'DELETE';
});

// Cancel button
cancelBtn.addEventListener('click', () => {
    confirmDialog.style.display = 'none';
    confirmInput.value = '';
});

// Close modal on background click
confirmDialog.addEventListener('click', (e) => {
    if (e.target === confirmDialog) {
        confirmDialog.style.display = 'none';
        confirmInput.value = '';
    }
});

// Confirm delete button
confirmDeleteBtn.addEventListener('click', async () => {
    if (confirmInput.value.trim() !== 'DELETE') {
        return;
    }
    
    try {
        // Disable button and show loading state
        confirmDeleteBtn.disabled = true;
        confirmDeleteBtn.textContent = 'Deleting...';
        
        const response = await fetch('/api/clear-all-data', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            }
        });
        
        const result = await response.json();
        
        if (result.success) {
            confirmDialog.style.display = 'none';
            showMessage(`✅ All data cleared successfully! 
                Agent folders reset: ${result.deleted.agent_folders}, 
                Stock files deleted: ${result.deleted.stock_files}, 
                Summary files deleted: ${result.deleted.summary_files}`, 'success');
            
            // Refresh the page after 2 seconds to show clean state
            setTimeout(() => {
                window.location.reload();
            }, 2000);
        } else {
            confirmDialog.style.display = 'none';
            showMessage('❌ Error: ' + result.error, 'error');
        }
    } catch (error) {
        console.error('Error clearing data:', error);
        confirmDialog.style.display = 'none';
        showMessage('❌ Error clearing data: ' + error.message, 'error');
    } finally {
        confirmDeleteBtn.disabled = false;
        confirmDeleteBtn.textContent = 'Delete Everything';
    }
});

// Keyboard shortcut: ESC to close modal
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && confirmDialog.style.display === 'flex') {
        confirmDialog.style.display = 'none';
        confirmInput.value = '';
    }
});

loadConfig();
