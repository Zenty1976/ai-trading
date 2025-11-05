let updateIntervalId = null;
let analysisIntervalId = null;
let isUpdating = false;
let isAnalyzing = false;
let displayedLogCount = 0; // Track how many logs we've already displayed

// Load initial stock data info
async function loadStockDataInfo() {
    try {
        const response = await fetch('/api/stock-data-info');
        const data = await response.json();
        
        document.getElementById('lastUpdated').textContent = data.last_updated || 'Never';
        document.getElementById('dataProvider').textContent = data.provider || 'Unknown';
        document.getElementById('tradingPeriod').textContent = data.trading_period || 'Not configured';
    } catch (error) {
        console.error('Error loading stock data info:', error);
        document.getElementById('lastUpdated').textContent = 'Error loading info';
    }
}

// Update stock data
async function updateStockData() {
    if (isUpdating) return;
    
    isUpdating = true;
    const btn = document.getElementById('updateStockDataBtn');
    const btnText = document.getElementById('updateBtnText');
    const progressText = document.getElementById('updateProgress');
    const statusDiv = document.getElementById('updateStatus');
    
    btn.disabled = true;
    btnText.style.display = 'none';
    progressText.style.display = 'block';
    progressText.textContent = '🔄 Starting update... 0%';
    
    statusDiv.style.display = 'block';
    statusDiv.className = 'status-message info';
    statusDiv.textContent = 'Initializing stock data update...';
    
    try {
        // Start the update process
        const response = await fetch('/api/update-stock-data', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' }
        });
        
        const result = await response.json();
        
        if (!result.success) {
            throw new Error(result.error || 'Failed to start update');
        }
        
        // Poll for progress
        updateIntervalId = setInterval(async () => {
            try {
                const progressResponse = await fetch('/api/stock-data-progress');
                const progressData = await progressResponse.json();
                
                if (progressData.status === 'running') {
                    const percent = Math.round(progressData.progress);
                    progressText.textContent = `🔄 Updating... ${percent}%`;
                    statusDiv.textContent = progressData.message || `Processing ${progressData.current_symbol || '...'}`;
                } else if (progressData.status === 'completed') {
                    clearInterval(updateIntervalId);
                    updateIntervalId = null;
                    
                    progressText.textContent = '✅ Update Complete!';
                    statusDiv.className = 'status-message success';
                    statusDiv.textContent = progressData.message || 'Stock data updated successfully!';
                    
                    // Reload stock data info
                    setTimeout(() => {
                        loadStockDataInfo();
                        btnText.style.display = 'block';
                        progressText.style.display = 'none';
                        btn.disabled = false;
                        isUpdating = false;
                    }, 2000);
                } else if (progressData.status === 'error') {
                    clearInterval(updateIntervalId);
                    updateIntervalId = null;
                    
                    progressText.textContent = '❌ Update Failed';
                    statusDiv.className = 'status-message error';
                    statusDiv.textContent = progressData.error || 'An error occurred during update';
                    
                    setTimeout(() => {
                        btnText.style.display = 'block';
                        progressText.style.display = 'none';
                        btn.disabled = false;
                        isUpdating = false;
                    }, 3000);
                }
            } catch (error) {
                console.error('Error checking progress:', error);
            }
        }, 1000);
        
    } catch (error) {
        console.error('Error updating stock data:', error);
        progressText.textContent = '❌ Update Failed';
        statusDiv.className = 'status-message error';
        statusDiv.textContent = error.message || 'Failed to update stock data';
        
        setTimeout(() => {
            btnText.style.display = 'block';
            progressText.style.display = 'none';
            btn.disabled = false;
            isUpdating = false;
        }, 3000);
    }
}

// Run analysis
async function runAnalysis() {
    if (isAnalyzing) return;
    
    isAnalyzing = true;
    displayedLogCount = 0; // Reset log counter
    const startBtn = document.getElementById('runAnalysisBtn');
    const stopBtn = document.getElementById('stopAnalysisBtn');
    const consoleOutput = document.getElementById('consoleOutput');
    
    // Hide Start button, show Stop button
    startBtn.style.display = 'none';
    stopBtn.style.display = 'inline-block';
    
    // Clear console
    consoleOutput.innerHTML = '';
    addConsoleMessage('Starting trading training...', 'info');
    
    try {
        // Start analysis
        const response = await fetch('/api/run-analysis', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' }
        });
        
        const result = await response.json();
        
        if (!result.success) {
            throw new Error(result.error || 'Failed to start analysis');
        }
        
        addConsoleMessage('Training process started successfully', 'success');
        
        // Start polling for updates
        startTrainingPolling();
        
    } catch (error) {
        console.error('Error running analysis:', error);
        addConsoleMessage('❌ Error: ' + error.message, 'error');
        stopAnalysis();
    }
}

// Stop analysis
async function stopAnalysis() {
    if (analysisIntervalId) {
        clearInterval(analysisIntervalId);
        analysisIntervalId = null;
    }
    
    // Try to stop the backend process
    try {
        await fetch('/api/stop-analysis', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' }
        });
        addConsoleMessage('Training stopped by user', 'info');
    } catch (error) {
        console.error('Error stopping analysis:', error);
    }
    
    isAnalyzing = false;
    document.getElementById('runAnalysisBtn').style.display = 'inline-block';
    document.getElementById('stopAnalysisBtn').style.display = 'none';
}

// Add message to console
function addConsoleMessage(message, type = 'info') {
    const consoleOutput = document.getElementById('consoleOutput');
    
    // Remove placeholder if exists
    const placeholder = consoleOutput.querySelector('.console-placeholder');
    if (placeholder) {
        placeholder.remove();
    }
    
    const line = document.createElement('div');
    line.className = `console-line ${type}`;
    
    // Add timestamp
    const timestamp = new Date().toLocaleTimeString();
    line.textContent = `[${timestamp}] ${message}`;
    
    consoleOutput.appendChild(line);
    
    // Auto-scroll to bottom
    consoleOutput.scrollTop = consoleOutput.scrollHeight;
}

// Clear console
function clearConsole() {
    const consoleOutput = document.getElementById('consoleOutput');
    consoleOutput.innerHTML = '<div class="console-placeholder">Console output will appear here when analysis is running...</div>';
}

// Check if training is running when page loads
async function checkTrainingStatus() {
    try {
        const response = await fetch('/api/analysis-logs');
        const data = await response.json();
        
        // If training is running or just completed, restore the state
        if (data.status === 'running') {
            console.log('Detected running training session, restoring state...');
            
            isAnalyzing = true;
            const runBtn = document.getElementById('runAnalysisBtn');
            const stopBtn = document.getElementById('stopAnalysisBtn');
            const btnText = document.getElementById('trainingBtnText');
            const progressText = document.getElementById('trainingProgress');
            const statusDiv = document.getElementById('trainingStatus');
            
            // Show stop button
            runBtn.style.display = 'none';
            stopBtn.style.display = 'inline-block';
            
            // Show progress in button
            if (data.progress !== undefined) {
                const percent = Math.round(data.progress);
                btnText.style.display = 'none';
                progressText.style.display = 'block';
                progressText.textContent = `🏃 Training... ${percent}%`;
                
                statusDiv.style.display = 'block';
                statusDiv.className = 'status-message info';
                let statusMsg = `Progress: ${data.current_step || 0}/${data.total_steps || 0} steps`;
                if (data.current_model) {
                    statusMsg += ` | ${data.current_model}`;
                }
                if (data.current_day) {
                    statusMsg += ` | ${data.current_day}`;
                }
                statusDiv.textContent = statusMsg;
            }
            
            // Clear console and add all existing logs
            const consoleOutput = document.getElementById('consoleOutput');
            consoleOutput.innerHTML = '';
            
            displayedLogCount = 0; // Reset counter
            if (data.logs && data.logs.length > 0) {
                data.logs.forEach(log => {
                    addConsoleMessage(log.message, log.type || 'info');
                    displayedLogCount++;
                });
            }
            
            // Start polling for new updates
            startTrainingPolling();
            
        } else if (data.status === 'completed') {
            // Show completed logs if any
            if (data.logs && data.logs.length > 0) {
                const consoleOutput = document.getElementById('consoleOutput');
                consoleOutput.innerHTML = '';
                data.logs.forEach(log => {
                    addConsoleMessage(log.message, log.type || 'info');
                });
            }
        }
    } catch (error) {
        console.error('Error checking training status:', error);
    }
}

// Start polling for training updates (separated so we can reuse it)
function startTrainingPolling() {
    if (analysisIntervalId) {
        clearInterval(analysisIntervalId);
    }
    
    const btnText = document.getElementById('trainingBtnText');
    const progressText = document.getElementById('trainingProgress');
    const statusDiv = document.getElementById('trainingStatus');
    
    analysisIntervalId = setInterval(async () => {
        try {
            const logsResponse = await fetch('/api/analysis-logs');
            const logsData = await logsResponse.json();
            
            // Update progress display
            if (logsData.status === 'running' && logsData.progress !== undefined) {
                const percent = Math.round(logsData.progress);
                btnText.style.display = 'none';
                progressText.style.display = 'block';
                progressText.textContent = `🏃 Training... ${percent}%`;
                
                statusDiv.style.display = 'block';
                statusDiv.className = 'status-message info';
                let statusMsg = `Progress: ${logsData.current_step || 0}/${logsData.total_steps || 0} steps`;
                if (logsData.current_model) {
                    statusMsg += ` | ${logsData.current_model}`;
                }
                if (logsData.current_day) {
                    statusMsg += ` | ${logsData.current_day}`;
                }
                statusDiv.textContent = statusMsg;
            }
            
            // Add only new logs to console (skip already displayed ones)
            if (logsData.logs && logsData.logs.length > displayedLogCount) {
                const newLogs = logsData.logs.slice(displayedLogCount);
                newLogs.forEach(log => {
                    addConsoleMessage(log.message, log.type || 'info');
                    displayedLogCount++;
                });
            }
            
            // Handle completion
            if (logsData.status === 'completed') {
                clearInterval(analysisIntervalId);
                analysisIntervalId = null;
                
                progressText.textContent = '✅ Training Complete!';
                statusDiv.className = 'status-message success';
                statusDiv.textContent = 'Training completed successfully!';
                
                addConsoleMessage('✅ Training completed successfully!', 'success');
                
                setTimeout(() => {
                    btnText.style.display = 'block';
                    progressText.style.display = 'none';
                    stopAnalysis();
                }, 3000);
            } else if (logsData.status === 'error') {
                clearInterval(analysisIntervalId);
                analysisIntervalId = null;
                
                progressText.textContent = '❌ Training Failed';
                statusDiv.className = 'status-message error';
                statusDiv.textContent = logsData.error || 'An error occurred during training';
                
                addConsoleMessage('❌ Training failed: ' + (logsData.error || 'Unknown error'), 'error');
                
                setTimeout(() => {
                    btnText.style.display = 'block';
                    progressText.style.display = 'none';
                    stopAnalysis();
                }, 3000);
            }
        } catch (error) {
            console.error('Error fetching logs:', error);
        }
    }, 2000);
}

// Event listeners
document.getElementById('updateStockDataBtn').addEventListener('click', updateStockData);
document.getElementById('runAnalysisBtn').addEventListener('click', runAnalysis);
document.getElementById('stopAnalysisBtn').addEventListener('click', stopAnalysis);
document.getElementById('clearConsoleBtn').addEventListener('click', clearConsole);

// Load initial data and check training status
loadStockDataInfo();
checkTrainingStatus();
