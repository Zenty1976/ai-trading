document.addEventListener('DOMContentLoaded', async function() {
    // Tab switching logic
    const tabManual = document.getElementById('tabManual');
    const tabAuto = document.getElementById('tabAuto');
    const manualTabContent = document.getElementById('manualTabContent');
    const autoTabContent = document.getElementById('autoTabContent');
    
    function switchToTab(tab) {
        if (tab === 'manual') {
            // Show manual tab
            manualTabContent.style.display = 'block';
            autoTabContent.style.display = 'none';
            // Update tab styles
            tabManual.style.borderBottomColor = 'var(--accent-cyan)';
            tabManual.style.color = 'var(--accent-cyan)';
            tabManual.style.fontWeight = '600';
            tabAuto.style.borderBottomColor = 'transparent';
            tabAuto.style.color = 'var(--text-secondary)';
            tabAuto.style.fontWeight = '400';
        } else {
            // Show auto tab
            manualTabContent.style.display = 'none';
            autoTabContent.style.display = 'block';
            // Update tab styles
            tabAuto.style.borderBottomColor = 'var(--accent-cyan)';
            tabAuto.style.color = 'var(--accent-cyan)';
            tabAuto.style.fontWeight = '600';
            tabManual.style.borderBottomColor = 'transparent';
            tabManual.style.color = 'var(--text-secondary)';
            tabManual.style.fontWeight = '400';
        }
    }
    
    tabManual.addEventListener('click', () => switchToTab('manual'));
    tabAuto.addEventListener('click', () => switchToTab('auto'));
    
    // Auto mode configuration
    const autoAgentSelect = document.getElementById('autoAgentSelect');
    const autoFrequency = document.getElementById('autoFrequency');
    const autoTime = document.getElementById('autoTime');
    const autoTimeContainer = document.getElementById('autoTimeContainer');
    const autoToggleBtn = document.getElementById('autoToggleBtn');
    const autoToggleText = document.getElementById('autoToggleText');
    const autoStatusMessage = document.getElementById('autoStatusMessage');
    
    // Load auto settings from localStorage
    function loadAutoSettings() {
        const settings = JSON.parse(localStorage.getItem('autoModeSettings') || '{}');
        return {
            enabled: settings.enabled || false,
            agent: settings.agent || '',
            frequency: settings.frequency || 'daily',
            time: settings.time || '16:00',
            override_market_check: settings.override_market_check || false,
            dry_run: settings.dry_run || false
        };
    }
    
    // Save auto settings to localStorage
    function saveAutoSettings(settings) {
        localStorage.setItem('autoModeSettings', JSON.stringify(settings));
        updateAutoIndicators(settings.enabled);
    }
    
    // Update UI indicators based on auto mode status
    function updateAutoIndicators(isEnabled) {
        // Update Auto tab title
        tabAuto.textContent = isEnabled ? 'Auto (active)' : 'Auto';
        
        // Update navigation bar
        const navLink = document.querySelector('a[href="recommendation.html"]');
        if (navLink) {
            const existingIndicator = navLink.querySelector('.auto-indicator');
            if (existingIndicator) {
                existingIndicator.remove();
            }
            
            // Reset link text to default
            const linkTextNode = Array.from(navLink.childNodes).find(node => node.nodeType === Node.TEXT_NODE);
            if (linkTextNode) {
                linkTextNode.textContent = 'AI Trading';
            } else {
                navLink.textContent = 'AI Trading';
            }
            
            if (isEnabled) {
                const indicator = document.createElement('span');
                indicator.className = 'auto-indicator';
                indicator.style.cssText = 'margin-left: 0.5rem; font-size: 0.7rem; color: #ff4444; font-weight: 700; padding: 0.15rem 0.4rem; background: rgba(255, 68, 68, 0.15); border-radius: 4px; vertical-align: middle;';
                indicator.textContent = 'AUTO';
                navLink.appendChild(indicator);
            }
        }
        
        // Update toggle button
        if (isEnabled) {
            autoToggleBtn.style.background = 'linear-gradient(135deg, #4caf50, #45a049)';
            autoToggleBtn.style.color = '#ffffff';
            autoToggleBtn.style.borderColor = '#4caf50';
            autoToggleBtn.style.boxShadow = '0 0 20px rgba(76, 175, 80, 0.5)';
            autoToggleText.textContent = 'Auto Mode Active';
        } else {
            autoToggleBtn.style.background = 'var(--bg-secondary)';
            autoToggleBtn.style.color = 'var(--text-secondary)';
            autoToggleBtn.style.borderColor = 'var(--border-color)';
            autoToggleBtn.style.boxShadow = 'none';
            autoToggleText.textContent = 'Start Auto Mode';
        }
    }
    
    // Initialize auto settings
    let autoSettings = loadAutoSettings();
    autoAgentSelect.value = autoSettings.agent;
    autoFrequency.value = autoSettings.frequency;
    autoTime.value = autoSettings.time;
    const overrideCheckbox = document.getElementById('overrideMarketCheckbox');
    if (overrideCheckbox) {
        overrideCheckbox.checked = autoSettings.override_market_check || false;
    }
    const dryRunCheckbox = document.getElementById('dryRunCheckbox');
    if (dryRunCheckbox) {
        dryRunCheckbox.checked = autoSettings.dry_run || false;
    }
    updateAutoIndicators(autoSettings.enabled);
    
    // Show/hide time picker based on frequency (only show for 'daily' option)
    autoFrequency.addEventListener('change', function() {
        // Time picker is only needed for 'daily' option
        // '3xdaily' uses fixed market-based times, other options don't use time
        autoTimeContainer.style.display = this.value === 'daily' ? 'block' : 'none';
        
        // Update label for 3xdaily to explain the schedule
        const timeLabel = autoTimeContainer.querySelector('label');
        if (timeLabel) {
            if (this.value === '3xdaily') {
                // Show info about the 3 times (in case user sees it)
                timeLabel.textContent = '3x Daily: 10:30, 12:45, 16:30 ET';
            } else {
                timeLabel.textContent = 'Daily Time (Danish)';
            }
        }
    });
    
    // Initial visibility
    autoTimeContainer.style.display = autoSettings.frequency === 'daily' ? 'block' : 'none';
    
    // Countdown timer interval
    let countdownInterval = null;
    
    // Update progress tracker display
    function updateProgressTracker(executionProgress) {
        const progressTracker = document.getElementById('autoProgressTracker');
        const progressStepsList = document.getElementById('progressStepsList');
        
        if (!executionProgress || !executionProgress.steps || executionProgress.steps.length === 0) {
            progressTracker.style.display = 'none';
            return;
        }
        
        progressTracker.style.display = 'block';
        progressStepsList.innerHTML = '';
        
        executionProgress.steps.forEach((step, index) => {
            const stepDiv = document.createElement('div');
            stepDiv.style.cssText = 'display: flex; align-items: center; gap: 0.75rem; padding: 0.5rem; background: rgba(0, 0, 0, 0.2); border-radius: 6px;';
            
            const isCompleted = step.status === 'completed';
            const isCurrent = index === executionProgress.current_step && !isCompleted;
            
            let icon = '';
            let textColor = 'var(--text-secondary)';
            
            if (isCompleted) {
                icon = '✅';
                textColor = '#4caf50';
            } else if (isCurrent) {
                icon = '⏳';
                textColor = '#ffa500';
            } else {
                icon = '⏹️';
                textColor = 'var(--text-secondary)';
            }
            
            stepDiv.innerHTML = `
                <span style="font-size: 1.2rem;">${icon}</span>
                <span style="color: ${textColor}; font-size: 0.9rem; font-weight: ${isCurrent ? '600' : '400'};">${step.name}</span>
            `;
            
            progressStepsList.appendChild(stepDiv);
        });
    }
    
    // Track previous execution state for detecting completion
    let previouslyRunning = false;
    
    // Update countdown display
    async function updateCountdown() {
        try {
            const response = await fetch('/api/auto-mode/status');
            const status = await response.json();
            
            const countdownDisplay = document.getElementById('autoCountdownDisplay');
            const countdownTime = document.getElementById('countdownTime');
            const nextExecTime = document.getElementById('nextExecTime');
            const autoLastResult = document.getElementById('autoLastResult');
            const lastResultText = document.getElementById('lastResultText');
            const autoProgressTracker = document.getElementById('autoProgressTracker');
            
            if (status.enabled) {
                countdownDisplay.style.display = 'block';
                countdownTime.textContent = status.countdown_text || '--';
                nextExecTime.textContent = status.next_execution ? new Date(status.next_execution).toLocaleString('da-DK', {
                    timeZone: 'Europe/Copenhagen',
                    hour12: false,
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                }) : '--';
                
                // Update progress tracker when running
                if (status.is_running && status.execution_progress) {
                    updateProgressTracker(status.execution_progress);
                } else {
                    autoProgressTracker.style.display = 'none';
                }
                
                // Detect when execution just finished (was running, now not running)
                if (previouslyRunning && !status.is_running) {
                    console.log('Auto execution completed, refreshing portfolio and history...');
                    // Reload portfolio stats to show updated values
                    try {
                        const portfolioResponse = await fetch('/api/real-trading/portfolio');
                        if (portfolioResponse.ok) {
                            const updatedPortfolio = await portfolioResponse.json();
                            await updatePortfolioStats(updatedPortfolio);
                        }
                    } catch (err) {
                        console.error('Failed to refresh portfolio after auto execution:', err);
                    }
                    // Reload recommendation history
                    loadRecommendationHistory();
                }
                
                // Update tracking state
                previouslyRunning = status.is_running;
                
                // Show last result if available
                if (status.last_result) {
                    autoLastResult.style.display = 'block';
                    const result = status.last_result;
                    
                    // Format timestamp in Danish time
                    let timestampStr = '';
                    if (result.timestamp) {
                        const timestamp = new Date(result.timestamp);
                        timestampStr = timestamp.toLocaleString('da-DK', {
                            timeZone: 'Europe/Copenhagen',
                            hour12: false,
                            day: '2-digit',
                            month: '2-digit',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit'
                        });
                        timestampStr = ` (${timestampStr})`;
                    }
                    
                    if (result.success) {
                        lastResultText.innerHTML = `✅ ${result.message || `${result.buy_count} BUY, ${result.hold_count} HOLD, ${result.sell_count} SELL`}${timestampStr}`;
                        lastResultText.style.color = 'var(--success-color)';
                    } else {
                        lastResultText.innerHTML = `❌ Error: ${result.error || 'Unknown error'}${timestampStr}`;
                        lastResultText.style.color = 'var(--error-color)';
                    }
                } else {
                    autoLastResult.style.display = 'none';
                }
            } else {
                countdownDisplay.style.display = 'none';
                // Reset tracking when disabled
                previouslyRunning = false;
            }
        } catch (error) {
            console.error('Error updating countdown:', error);
        }
    }
    
    // Toggle auto mode
    autoToggleBtn.addEventListener('click', async function() {
        const currentEnabled = autoSettings.enabled;
        const newEnabled = !currentEnabled;
        
        try {
            // Show loading state
            autoToggleBtn.disabled = true;
            const statusMsg = autoStatusMessage.querySelector('p');
            statusMsg.textContent = newEnabled ? '⏳ Starting auto mode...' : '⏳ Stopping auto mode...';
            autoStatusMessage.style.background = 'rgba(255, 165, 0, 0.1)';
            statusMsg.style.color = 'orange';
            autoStatusMessage.style.display = 'block';
            
            if (newEnabled) {
                // Enable auto mode
                const agent = autoAgentSelect.value;
                const frequency = autoFrequency.value;
                const time = autoTime.value;
                const overrideCheckbox = document.getElementById('overrideMarketCheckbox');
                const override_market_check = overrideCheckbox ? overrideCheckbox.checked : false;
                const dryRunCheckboxEl = document.getElementById('dryRunCheckbox');
                const dry_run = dryRunCheckboxEl ? dryRunCheckboxEl.checked : false;
                
                if (!agent) {
                    alert('Please select an agent');
                    autoToggleBtn.disabled = false;
                    autoStatusMessage.style.display = 'none';
                    return;
                }
                
                const response = await fetch('/api/auto-mode/enable', {
                    method: 'POST',
                    headers: {'Content-Type': 'application/json'},
                    body: JSON.stringify({ agent, frequency, time, override_market_check, dry_run })
                });
                
                const result = await response.json();
                
                if (response.ok) {
                    autoSettings.enabled = true;
                    autoSettings.agent = agent;
                    autoSettings.frequency = frequency;
                    autoSettings.time = time;
                    autoSettings.override_market_check = override_market_check;
                    autoSettings.dry_run = dry_run;
                    saveAutoSettings(autoSettings);
                    
                    // Start countdown updates
                    if (countdownInterval) clearInterval(countdownInterval);
                    countdownInterval = setInterval(updateCountdown, 1000);
                    updateCountdown();
                    
                    // Show status message
                    const statusMsg = autoStatusMessage.querySelector('p');
                    let freqText = '';
                    switch(frequency) {
                        case 'daily': freqText = `daily at ${time} Danish time`; break;
                        case 'hourly': freqText = 'every hour'; break;
                        case '15min': freqText = 'every 15 minutes'; break;
                        case '1min': freqText = 'every minute'; break;
                    }
                    statusMsg.textContent = `✅ Auto mode enabled! Bot will run ${freqText} using ${agent}`;
                    autoStatusMessage.style.background = 'rgba(76, 175, 80, 0.1)';
                    statusMsg.style.color = '#4caf50';
                    autoStatusMessage.style.display = 'block';
                    setTimeout(() => autoStatusMessage.style.display = 'none', 5000);
                } else {
                    alert(`Error: ${result.error || 'Failed to enable auto mode'}`);
                }
            } else {
                // Disable auto mode
                const response = await fetch('/api/auto-mode/disable', {
                    method: 'POST',
                    headers: {'Content-Type': 'application/json'}
                });
                
                if (response.ok) {
                    autoSettings.enabled = false;
                    saveAutoSettings(autoSettings);
                    
                    // Stop countdown updates
                    if (countdownInterval) {
                        clearInterval(countdownInterval);
                        countdownInterval = null;
                    }
                    
                    // Hide countdown display and last result
                    document.getElementById('autoCountdownDisplay').style.display = 'none';
                    document.getElementById('autoLastResult').style.display = 'none';
                    
                    // Show status message
                    statusMsg.textContent = '⏸️ Auto mode disabled';
                    autoStatusMessage.style.background = 'rgba(255, 68, 68, 0.1)';
                    statusMsg.style.color = '#ff4444';
                    autoStatusMessage.style.display = 'block';
                    setTimeout(() => autoStatusMessage.style.display = 'none', 5000);
                }
            }
        } catch (error) {
            console.error('Error toggling auto mode:', error);
            alert('Failed to toggle auto mode. Check console for details.');
        } finally {
            // Re-enable button
            autoToggleBtn.disabled = false;
        }
    });
    
    // Check auto mode status on page load
    if (autoSettings.enabled) {
        updateCountdown();
        countdownInterval = setInterval(updateCountdown, 1000);
    }
    
    // Initialize to Auto tab (default)
    switchToTab('auto');
    
    const agentSelect = document.getElementById('agentSelect');
    const dateSelect = document.getElementById('dateSelect');
    const getRecommendationBtn = document.getElementById('getRecommendationBtn');
    const recommendationStatus = document.getElementById('recommendationStatus');
    const recommendationEmpty = document.getElementById('recommendationEmpty');
    const recommendationResult = document.getElementById('recommendationResult');
    const recommendationText = document.getElementById('recommendationText');
    const resultAgent = document.getElementById('resultAgent');
    const resultDate = document.getElementById('resultDate');
    const debugToggle = document.getElementById('debugToggle');
    const debugSection = document.getElementById('debugSection');
    const debugPrompt = document.getElementById('debugPrompt');
    const responseToggle = document.getElementById('responseToggle');
    const responseSection = document.getElementById('responseSection');
    const summaryEmpty = document.getElementById('summaryEmpty');
    const summaryBuy = document.getElementById('summaryBuy');
    const summarySell = document.getElementById('summarySell');
    const summaryHold = document.getElementById('summaryHold');
    const buyList = document.getElementById('buyList');
    const sellList = document.getElementById('sellList');
    const holdList = document.getElementById('holdList');
    
    // Modal elements
    const buyModal = document.getElementById('buyModal');
    const buySymbol = document.getElementById('buySymbol');
    const buyQuantity = document.getElementById('buyQuantity');
    const buyRecommendedQty = document.getElementById('buyRecommendedQty');
    const buyPrice = document.getElementById('buyPrice');
    const buyTotalCost = document.getElementById('buyTotalCost');
    const buyCancelBtn = document.getElementById('buyCancelBtn');
    const buyConfirmBtn = document.getElementById('buyConfirmBtn');
    
    const sellModal = document.getElementById('sellModal');
    const sellSymbol = document.getElementById('sellSymbol');
    const sellCurrentHoldings = document.getElementById('sellCurrentHoldings');
    const sellQuantity = document.getElementById('sellQuantity');
    const sellRecommendedQty = document.getElementById('sellRecommendedQty');
    const sellPrice = document.getElementById('sellPrice');
    const sellTotalProceeds = document.getElementById('sellTotalProceeds');
    const sellCancelBtn = document.getElementById('sellCancelBtn');
    const sellConfirmBtn = document.getElementById('sellConfirmBtn');
    
    // Recommendation state for tracking cash and pending buys
    let recommendationState = {
        cashBaseline: 0,
        pendingBuys: []  // Array of {symbol, totalCost, element, confirmed}
    };
    
    // Portfolio data for sell modal
    let portfolioData = null;
    
    // Set default date to today
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    dateSelect.value = `${year}-${month}-${day}`;
    
    debugToggle.addEventListener('click', function() {
        const isVisible = debugSection.style.display !== 'none';
        debugSection.style.display = isVisible ? 'none' : 'block';
        debugToggle.querySelector('span').textContent = isVisible ? '▶' : '▼';
    });
    
    responseToggle.addEventListener('click', function() {
        const isVisible = responseSection.style.display !== 'none';
        responseSection.style.display = isVisible ? 'none' : 'block';
        responseToggle.querySelector('span').textContent = isVisible ? '▶' : '▼';
    });
    
    try {
        const response = await fetch('/api/agents');
        if (!response.ok) {
            throw new Error('Failed to fetch agents');
        }
        
        const agents = await response.json();
        
        // Populate manual agent select
        agentSelect.innerHTML = '';
        agents.forEach(agent => {
            const option = document.createElement('option');
            option.value = agent;
            option.textContent = agent;
            agentSelect.appendChild(option);
        });
        
        // Populate auto agent select
        autoAgentSelect.innerHTML = '';
        agents.forEach(agent => {
            const option = document.createElement('option');
            option.value = agent;
            option.textContent = agent;
            autoAgentSelect.appendChild(option);
        });
        
        // Restore auto agent selection from settings
        if (autoSettings.agent && agents.includes(autoSettings.agent)) {
            autoAgentSelect.value = autoSettings.agent;
        }
    } catch (error) {
        console.error('Error loading agents:', error);
        agentSelect.innerHTML = '<option value="">Error loading agents</option>';
        autoAgentSelect.innerHTML = '<option value="">Error loading agents</option>';
    }
    
    // Load and display portfolio stats
    try {
        const portfolioResponse = await fetch('/api/real-trading/portfolio');
        if (portfolioResponse.ok) {
            portfolioData = await portfolioResponse.json();
            await updatePortfolioStats(portfolioData);
        }
    } catch (error) {
        console.error('Error loading portfolio:', error);
    }
    
    async function updatePortfolioStats(portfolio) {
        const cash = portfolio.cash || 0;
        let portfolioValue = portfolio.portfolio_value || cash;
        
        // Calculate holdings value using latest prices if not provided
        if (!portfolio.portfolio_value && portfolio.positions && Object.keys(portfolio.positions).length > 0) {
            for (const [symbol, quantity] of Object.entries(portfolio.positions)) {
                const price = await getLatestPrice(symbol);
                if (price) {
                    portfolioValue += price * quantity;
                }
            }
        }
        
        // Format portfolio value with daily change
        let portfolioText = '$' + portfolioValue.toFixed(2);
        const pctChange = portfolio.pct_change;
        if (pctChange !== null && pctChange !== undefined) {
            const changeColor = pctChange >= 0 ? '#4caf50' : '#ff5252'; // Green or Red
            const changeSymbol = pctChange >= 0 ? '+' : '';
            portfolioText += ` <span style="color: ${changeColor}; font-weight: 600;">${changeSymbol}${pctChange.toFixed(2)}%</span>`;
        }
        
        document.getElementById('cash-available').textContent = '$' + cash.toFixed(2);
        document.getElementById('portfolio-value').innerHTML = portfolioText;
    }
    
    async function getLatestPrice(symbol) {
        try {
            const response = await fetch(`/data/daily_prices_${symbol}.json`);
            if (!response.ok) return null;
            
            const rawData = await response.json();
            const timeSeries = rawData['Time Series (Daily)'] || rawData;
            const dates = Object.keys(timeSeries).sort();
            
            if (dates.length === 0) return null;
            
            const latestDate = dates[dates.length - 1];
            const priceData = timeSeries[latestDate];
            return parseFloat(priceData['4. close'] || priceData.close || priceData.Close);
        } catch (err) {
            console.warn(`Could not get price for ${symbol}:`, err);
            return null;
        }
    }
    
    // Helper functions for estimated cash management
    function refreshEstimatedCash() {
        // Calculate cumulative estimated cash for all pending (not confirmed) buys
        let runningCash = recommendationState.cashBaseline;
        
        recommendationState.pendingBuys.forEach(buy => {
            if (!buy.confirmed) {
                runningCash -= buy.totalCost;
                
                // Use renderEstimatedCash to create or update the element
                renderEstimatedCash(buy.element, runningCash);
            }
        });
    }
    
    function markBuyConfirmed(symbol, newCashBalance) {
        // Find the buy in pending list and mark as confirmed
        const buyIndex = recommendationState.pendingBuys.findIndex(b => b.symbol === symbol && !b.confirmed);
        
        if (buyIndex !== -1) {
            const buy = recommendationState.pendingBuys[buyIndex];
            buy.confirmed = true;
            
            // Remove estimated cash display from this item
            const estimatedEl = buy.element.querySelector('.estimated-cash');
            if (estimatedEl) {
                estimatedEl.remove();
            }
            
            // Defensive: Only update baseline if newCashBalance is a valid number
            if (typeof newCashBalance === 'number' && !isNaN(newCashBalance)) {
                recommendationState.cashBaseline = newCashBalance;
            } else {
                console.warn(`markBuyConfirmed: Invalid cash balance received (${newCashBalance}), keeping current baseline $${recommendationState.cashBaseline}`);
                // Keep current baseline to prevent NaN propagation
            }
            
            // Refresh estimated cash for remaining pending buys (works even with old baseline)
            refreshEstimatedCash();
        }
    }
    
    function renderEstimatedCash(element, estimatedCash) {
        // Add estimated cash subline to a buy recommendation
        const existingEl = element.querySelector('.estimated-cash');
        if (existingEl) {
            existingEl.remove();
        }
        
        const estimatedDiv = document.createElement('div');
        estimatedDiv.className = 'estimated-cash';
        estimatedDiv.style.cssText = 'font-size: 0.9rem; color: var(--text-secondary); margin-top: 0.25rem; text-align: right;';
        estimatedDiv.textContent = `Estimated Cash After Buy: $${estimatedCash.toFixed(2)}`;
        
        element.querySelector('div').appendChild(estimatedDiv);
    }
    
    getRecommendationBtn.addEventListener('click', async function() {
        const agent = agentSelect.value;
        const date = dateSelect.value;
        
        if (!agent || !date) {
            showStatus('Please select both agent and date', 'error');
            return;
        }
        
        getRecommendationBtn.disabled = true;
        getRecommendationBtn.textContent = 'Loading...';
        showStatus('Fetching stock prices and generating recommendation...', 'info');
        
        try {
            const response = await fetch('/api/recommendation', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ agent, date }),
            });
            
            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error || 'Failed to get recommendation');
            }
            
            const data = await response.json();
            
            recommendationEmpty.style.display = 'none';
            recommendationResult.style.display = 'block';
            resultAgent.textContent = agent;
            resultDate.textContent = new Date(date).toLocaleDateString('da-DK', {
                timeZone: 'Europe/Copenhagen',
                day: '2-digit',
                month: '2-digit',
                year: 'numeric'
            });
            recommendationText.textContent = data.recommendation;
            
            // Display the request message (prompt) in debug section
            if (data.request_message) {
                debugPrompt.textContent = data.request_message;
            } else {
                debugPrompt.textContent = 'Prompt unavailable';
            }
            
            // Use structured data if available, otherwise fall back to text parsing
            if (data.structured_data && data.structured_data.recommendations) {
                displaySummaryFromJSON(data.structured_data);
            } else {
                // Fallback to old text parsing for backwards compatibility
                displaySummary(data.recommendation);
            }
            
            // Attach event listeners to Confirm buttons (using event delegation)
            attachConfirmListeners();
            
            showStatus('Recommendation generated successfully!', 'success');
            setTimeout(() => {
                recommendationStatus.style.display = 'none';
            }, 3000);
        } catch (error) {
            console.error('Error getting recommendation:', error);
            showStatus(`Error: ${error.message}`, 'error');
        } finally {
            getRecommendationBtn.disabled = false;
            getRecommendationBtn.textContent = 'Get Recommendation';
        }
    });
    
    function parseRecommendation(text) {
        const buyRecommendations = [];
        const sellRecommendations = [];
        const holdRecommendations = [];
        
        // Split into lines for parsing
        const lines = text.split('\n');
        
        // Common stock symbols pattern (2-5 uppercase letters)
        const stockPattern = /\b([A-Z]{2,5})\b/g;
        
        // Pattern for actions - more flexible to catch various formats
        const buyPattern = /\b(BUY|PURCHASE|ACQUIRE|LONG):\s*/i;
        const sellPattern = /\b(SELL|SHORT|EXIT|CLOSE):\s*/i;
        const holdPattern = /\b(HOLD|KEEP|MAINTAIN):\s*/i;
        
        // Price pattern
        const pricePattern = /\$(\d+\.?\d*)/g;
        
        // Quantity pattern - looks for numbers before or after stock symbols
        const quantityPattern = /(\d+)\s*(shares?|stocks?|units?)?/gi;
        
        // Helper function to find reasoning for a specific stock in the full text
        function findReasoningForStock(stock, fullText) {
            // AI provides reasoning after the recommendation list
            // Look for patterns like:
            // "AAPL: reasoning here" or "Apple: reasoning here" in the reasoning section
            // Or just text that discusses the stock after recommendations
            
            const lines = fullText.split('\n');
            let reasoning = '';
            
            // Find all lines that mention this stock
            const stockMentions = [];
            for (let i = 0; i < lines.length; i++) {
                const line = lines[i].trim();
                
                // Skip the actual BUY/SELL/HOLD recommendation lines
                if ((buyPattern.test(line) || sellPattern.test(line) || holdPattern.test(line)) && 
                    line.match(/\d+\s*shares?/i)) {
                    continue;
                }
                
                // Look for lines that mention this stock
                if (line.includes(stock)) {
                    stockMentions.push({ index: i, line: line });
                }
            }
            
            // Process stock mentions to find reasoning
            for (const mention of stockMentions) {
                const line = mention.line;
                
                // Skip very short lines
                if (line.length < 20) continue;
                
                // Try to extract reasoning from the line
                let extractedReasoning = '';
                
                // Pattern 1: "AAPL: reasoning text here"
                const colonPattern = new RegExp(`${stock}[:\\s-]+(.+)`, 'i');
                const colonMatch = line.match(colonPattern);
                if (colonMatch && colonMatch[1]) {
                    extractedReasoning = colonMatch[1].trim();
                }
                
                // Pattern 2: Just a line that mentions the stock with meaningful text
                if (!extractedReasoning && line.length > 30) {
                    // Remove the stock symbol and clean up
                    extractedReasoning = line.replace(new RegExp(`\\b${stock}\\b`, 'gi'), stock)
                                            .replace(/^[\*\-\•]\s*/, '')
                                            .trim();
                }
                
                // Check if this looks like actual reasoning (not just price/quantity info)
                if (extractedReasoning && 
                    extractedReasoning.length > 20 &&
                    !extractedReasoning.match(/^\d+\s*shares?/i) &&
                    !extractedReasoning.match(/^@?\s*\$\d+/) &&
                    extractedReasoning.match(/[a-z]{4,}/i)) { // Has meaningful words
                    reasoning = extractedReasoning;
                    break;
                }
            }
            
            // If still no reasoning found, look for the stock name in reasoning paragraphs
            if (!reasoning) {
                // Look for sections that might be "Reasoning:" or just explanatory paragraphs
                let inReasoningSection = false;
                for (let i = 0; i < lines.length; i++) {
                    const line = lines[i].trim();
                    
                    // Check if we're entering a reasoning section
                    if (line.match(/^(reasoning|rationale|analysis|explanation):/i)) {
                        inReasoningSection = true;
                        continue;
                    }
                    
                    // Look for paragraphs that mention our stock
                    if (line.length > 40 && line.toLowerCase().includes(stock.toLowerCase())) {
                        // Skip if it's a recommendation line
                        if ((buyPattern.test(line) || sellPattern.test(line) || holdPattern.test(line)) && 
                            line.match(/\d+\s*shares?/i)) {
                            continue;
                        }
                        
                        let cleanLine = line.replace(/^[\*\-\•]\s*/, '').trim();
                        if (cleanLine.length > 30 && cleanLine.match(/[a-z]{4,}/i)) {
                            reasoning = cleanLine;
                            break;
                        }
                    }
                }
            }
            
            // Limit to reasonable length and add ellipsis
            if (reasoning.length > 85) {
                reasoning = reasoning.substring(0, 82) + '...';
            }
            
            return reasoning;
        }
        
        // Parse each line to find recommendations
        // Track current section (BUY/SELL/HOLD) for header-based format
        let currentSection = null;
        
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            
            // Skip empty lines
            if (!line.trim()) continue;
            
            // Check if this is a section header (e.g., "#### BUY", "## SELL", "HOLD")
            const headerBuyMatch = line.match(/^#+\s*(BUY|PURCHASE|ACQUIRE|LONG)\s*$/i);
            const headerSellMatch = line.match(/^#+\s*(SELL|SHORT|EXIT|CLOSE)\s*$/i);
            const headerHoldMatch = line.match(/^#+\s*(HOLD|KEEP|MAINTAIN)\s*$/i);
            
            if (headerBuyMatch) {
                currentSection = 'buy';
                continue;
            }
            if (headerSellMatch) {
                currentSection = 'sell';
                continue;
            }
            if (headerHoldMatch) {
                currentSection = 'hold';
                continue;
            }
            
            // Reset section if we hit another major header
            if (line.match(/^#+\s*[A-Z]/)) {
                currentSection = null;
            }
            
            // Parse based on current section (for header-based format)
            if (currentSection) {
                // Look for bullet points with stock symbols
                const bulletMatch = line.match(/^[\-\*•]\s*\*?\*?([A-Z]{2,5})\*?\*?[:]/);
                if (bulletMatch) {
                    const stock = bulletMatch[1];
                    if (['HOLD', 'SELL', 'BUY', 'USD', 'THE', 'FOR', 'AND', 'ALL'].includes(stock)) {
                        continue;
                    }
                    
                    const prices = [...line.matchAll(pricePattern)].map(m => `$${m[1]}`);
                    const quantities = [...line.matchAll(quantityPattern)].map(m => parseInt(m[1]));
                    const price = prices[0] || '';
                    const quantity = quantities[0] || null;
                    const rationale = findReasoningForStock(stock, text);
                    
                    if (currentSection === 'buy') {
                        const existingIdx = buyRecommendations.findIndex(r => r.symbol === stock);
                        if (existingIdx === -1) {
                            buyRecommendations.push({ 
                                symbol: stock, 
                                price: price,
                                quantity: quantity,
                                rationale: rationale || 'Market conditions favorable'
                            });
                        }
                    } else if (currentSection === 'sell') {
                        const existingIdx = sellRecommendations.findIndex(r => r.symbol === stock);
                        if (existingIdx === -1) {
                            sellRecommendations.push({ 
                                symbol: stock, 
                                price: price,
                                quantity: quantity,
                                rationale: rationale || 'Market conditions suggest exit'
                            });
                        }
                    } else if (currentSection === 'hold') {
                        const existingIdx = holdRecommendations.findIndex(r => r.symbol === stock);
                        if (existingIdx === -1) {
                            holdRecommendations.push({ 
                                symbol: stock,
                                quantity: quantity,
                                rationale: rationale || 'Maintaining current position'
                            });
                        }
                    }
                    continue;
                }
            }
            
            // Check for inline buy signals (original format: "BUY: AAPL 10 shares")
            if (buyPattern.test(line)) {
                const stocks = [...line.matchAll(stockPattern)].map(m => m[1]);
                const prices = [...line.matchAll(pricePattern)].map(m => `$${m[1]}`);
                const quantities = [...line.matchAll(quantityPattern)].map(m => parseInt(m[1]));
                
                if (stocks.length > 0) {
                    stocks.forEach((stock, idx) => {
                        if (['HOLD', 'SELL', 'BUY', 'USD', 'THE', 'FOR', 'AND', 'ALL'].includes(stock)) return;
                        
                        const price = prices[idx] || prices[0] || '';
                        const quantity = quantities[idx] || quantities[0] || null;
                        const rationale = findReasoningForStock(stock, text);
                        const existingIdx = buyRecommendations.findIndex(r => r.symbol === stock);
                        if (existingIdx === -1) {
                            buyRecommendations.push({ 
                                symbol: stock, 
                                price: price,
                                quantity: quantity,
                                rationale: rationale || 'Market conditions favorable'
                            });
                        }
                    });
                }
            }
            
            // Check for inline sell signals
            if (sellPattern.test(line)) {
                const stocks = [...line.matchAll(stockPattern)].map(m => m[1]);
                const prices = [...line.matchAll(pricePattern)].map(m => `$${m[1]}`);
                const quantities = [...line.matchAll(quantityPattern)].map(m => parseInt(m[1]));
                
                if (stocks.length > 0) {
                    stocks.forEach((stock, idx) => {
                        if (['HOLD', 'SELL', 'BUY', 'USD', 'THE', 'FOR', 'AND', 'ALL'].includes(stock)) return;
                        
                        const price = prices[idx] || prices[0] || '';
                        const quantity = quantities[idx] || quantities[0] || null;
                        const rationale = findReasoningForStock(stock, text);
                        const existingIdx = sellRecommendations.findIndex(r => r.symbol === stock);
                        if (existingIdx === -1) {
                            sellRecommendations.push({ 
                                symbol: stock, 
                                price: price,
                                quantity: quantity,
                                rationale: rationale || 'Market conditions suggest exit'
                            });
                        }
                    });
                }
            }
            
            // Check for inline hold signals
            if (holdPattern.test(line)) {
                const stocks = [...line.matchAll(stockPattern)].map(m => m[1]);
                const quantities = [...line.matchAll(quantityPattern)].map(m => parseInt(m[1]));
                
                if (stocks.length > 0) {
                    stocks.forEach((stock, idx) => {
                        if (['HOLD', 'SELL', 'BUY', 'USD', 'THE', 'FOR', 'AND', 'ALL'].includes(stock)) return;
                        
                        const quantity = quantities[idx] || quantities[0] || null;
                        const rationale = findReasoningForStock(stock, text);
                        const existingIdx = holdRecommendations.findIndex(r => r.symbol === stock);
                        if (existingIdx === -1) {
                            holdRecommendations.push({ 
                                symbol: stock,
                                quantity: quantity,
                                rationale: rationale || 'Maintaining current position'
                            });
                        }
                    });
                }
            }
        }
        
        return { buyRecommendations, sellRecommendations, holdRecommendations };
    }
    
    function displaySummaryFromJSON(structuredData) {
        // Clear previous lists
        buyList.innerHTML = '';
        sellList.innerHTML = '';
        holdList.innerHTML = '';
        
        // Initialize recommendation state with current cash baseline
        const cashElement = document.getElementById('cash-available');
        const currentCash = cashElement ? parseFloat(cashElement.textContent.replace('$', '').replace(',', '')) : 10000;
        recommendationState.cashBaseline = currentCash;
        recommendationState.pendingBuys = [];
        
        const buyRecommendations = [];
        const sellRecommendations = [];
        const holdRecommendations = [];
        
        // Parse structured recommendations
        if (structuredData.recommendations && Array.isArray(structuredData.recommendations)) {
            structuredData.recommendations.forEach(rec => {
                const action = (rec.action || '').toUpperCase();
                
                // Coerce to numbers to handle both string and numeric values from API
                const priceNum = Number(rec.price) || 0;
                const quantityNum = parseInt(rec.quantity) || 0;
                
                const recommendation = {
                    symbol: rec.symbol || 'UNKNOWN',
                    price: `$${priceNum.toFixed(2)}`,
                    quantity: quantityNum,
                    rationale: rec.reasoning || 'No reasoning provided'
                };
                
                if (action === 'BUY') {
                    buyRecommendations.push(recommendation);
                } else if (action === 'SELL') {
                    sellRecommendations.push(recommendation);
                } else if (action === 'HOLD') {
                    holdRecommendations.push(recommendation);
                }
            });
        }
        
        // Show/hide sections based on content
        const hasAnyRecommendations = buyRecommendations.length > 0 || 
                                       sellRecommendations.length > 0 || 
                                       holdRecommendations.length > 0;
        
        summaryEmpty.style.display = hasAnyRecommendations ? 'none' : 'block';
        
        // Display buy recommendations
        if (buyRecommendations.length > 0) {
            summaryBuy.style.display = 'block';
            buyRecommendations.forEach((rec, idx) => {
                const li = document.createElement('li');
                li.style.cssText = 'padding: 0.5rem; background: rgba(76, 175, 80, 0.1); border-left: 3px solid var(--success-color); margin-bottom: 0.5rem; border-radius: 4px; cursor: pointer; transition: background 0.2s;';
                li.id = `buy-${rec.symbol}-${idx}`;
                
                // Add hover event listeners for price chart tooltip
                li.addEventListener('mouseenter', (e) => {
                    li.style.background = 'rgba(76, 175, 80, 0.2)';
                    PriceTooltip.show(rec.symbol, e);
                });
                li.addEventListener('mousemove', PriceTooltip.updatePosition);
                li.addEventListener('mouseleave', () => {
                    li.style.background = 'rgba(76, 175, 80, 0.1)';
                    PriceTooltip.hide();
                });
                
                const priceNum = parseFloat(rec.price.replace('$', ''));
                const total = rec.quantity * priceNum;
                const detailsText = `${rec.quantity} shares @ ${rec.price} = $${total.toFixed(2)}`;
                const totalPrice = total.toFixed(2);
                
                li.innerHTML = `
                    <div>
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.25rem;">
                            <span style="font-weight: 600; color: var(--success-color);">${rec.symbol}</span>
                            <div style="display: flex; align-items: center; gap: 0.5rem;">
                                <span style="color: var(--text-secondary); font-size: 0.9rem;">${detailsText}</span>
                                <button class="confirm-btn" data-action="buy" data-symbol="${rec.symbol}" data-quantity="${rec.quantity}" data-price="${rec.price}" data-total="${totalPrice}" style="padding: 0.4rem 1rem; background: var(--success-color); color: white; border: 1px solid rgba(255,255,255,0.2); border-radius: 6px; cursor: pointer; font-size: 0.9rem; font-weight: 600; transition: all 0.2s; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">Confirm</button>
                            </div>
                        </div>
                        ${rec.rationale ? `<div style="font-size: 0.85rem; color: var(--text-secondary); font-style: italic; opacity: 0.9; margin-top: 0.25rem;">${rec.rationale}</div>` : ''}
                    </div>
                `;
                buyList.appendChild(li);
                
                // Register this buy in pendingBuys array for estimated cash tracking
                recommendationState.pendingBuys.push({
                    symbol: rec.symbol,
                    totalCost: total,
                    element: li,
                    confirmed: false
                });
            });
            
            // Calculate and render estimated cash for all buys after building the list
            console.log('💰 Initializing estimated cash. Cash baseline:', recommendationState.cashBaseline, 'Pending buys:', recommendationState.pendingBuys.length);
            refreshEstimatedCash();
        } else {
            summaryBuy.style.display = 'none';
        }
        
        // Display sell recommendations
        if (sellRecommendations.length > 0) {
            summarySell.style.display = 'block';
            sellRecommendations.forEach((rec, idx) => {
                const li = document.createElement('li');
                li.style.cssText = 'padding: 0.5rem; background: rgba(255, 68, 68, 0.1); border-left: 3px solid var(--error-color); margin-bottom: 0.5rem; border-radius: 4px; cursor: pointer; transition: background 0.2s;';
                li.id = `sell-${rec.symbol}-${idx}`;
                
                // Add hover event listeners for price chart tooltip
                li.addEventListener('mouseenter', (e) => {
                    li.style.background = 'rgba(255, 68, 68, 0.2)';
                    PriceTooltip.show(rec.symbol, e);
                });
                li.addEventListener('mousemove', PriceTooltip.updatePosition);
                li.addEventListener('mouseleave', () => {
                    li.style.background = 'rgba(255, 68, 68, 0.1)';
                    PriceTooltip.hide();
                });
                
                const priceNum = parseFloat(rec.price.replace('$', ''));
                const total = rec.quantity * priceNum;
                const detailsText = `${rec.quantity} shares @ ${rec.price} = $${total.toFixed(2)}`;
                const totalPrice = total.toFixed(2);
                
                li.innerHTML = `
                    <div>
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.25rem;">
                            <span style="font-weight: 600; color: var(--error-color);">${rec.symbol}</span>
                            <div style="display: flex; align-items: center; gap: 0.5rem;">
                                <span style="color: var(--text-secondary); font-size: 0.9rem;">${detailsText}</span>
                                <button class="confirm-btn" data-action="sell" data-symbol="${rec.symbol}" data-quantity="${rec.quantity}" data-price="${rec.price}" data-total="${totalPrice}" style="padding: 0.4rem 1rem; background: var(--error-color); color: white; border: 1px solid rgba(255,255,255,0.2); border-radius: 6px; cursor: pointer; font-size: 0.9rem; font-weight: 600; transition: all 0.2s; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">Confirm</button>
                            </div>
                        </div>
                        ${rec.rationale ? `<div style="font-size: 0.85rem; color: var(--text-secondary); font-style: italic; opacity: 0.9; margin-top: 0.25rem;">${rec.rationale}</div>` : ''}
                    </div>
                `;
                sellList.appendChild(li);
            });
        } else {
            summarySell.style.display = 'none';
        }
        
        // Display hold recommendations
        if (holdRecommendations.length > 0) {
            summaryHold.style.display = 'block';
            holdRecommendations.forEach((rec, idx) => {
                const li = document.createElement('li');
                li.style.cssText = 'padding: 0.5rem; background: rgba(66, 153, 225, 0.1); border-left: 3px solid var(--primary-color); margin-bottom: 0.5rem; border-radius: 4px; cursor: pointer; transition: background 0.2s;';
                li.id = `hold-${rec.symbol}-${idx}`;
                
                // Add hover event listeners for price chart tooltip
                li.addEventListener('mouseenter', (e) => {
                    li.style.background = 'rgba(66, 153, 225, 0.2)';
                    PriceTooltip.show(rec.symbol, e);
                });
                li.addEventListener('mousemove', PriceTooltip.updatePosition);
                li.addEventListener('mouseleave', () => {
                    li.style.background = 'rgba(66, 153, 225, 0.1)';
                    PriceTooltip.hide();
                });
                
                const detailsText = `${rec.quantity} shares`;
                
                li.innerHTML = `
                    <div>
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.25rem;">
                            <span style="font-weight: 600; color: var(--primary-color);">${rec.symbol}</span>
                            <span style="color: var(--text-secondary); font-size: 0.9rem;">${detailsText}</span>
                        </div>
                        ${rec.rationale ? `<div style="font-size: 0.85rem; color: var(--text-secondary); font-style: italic; opacity: 0.9; margin-top: 0.25rem;">${rec.rationale}</div>` : ''}
                    </div>
                `;
                holdList.appendChild(li);
            });
        } else {
            summaryHold.style.display = 'none';
        }
    }
    
    function displaySummary(text) {
        const { buyRecommendations, sellRecommendations, holdRecommendations } = parseRecommendation(text);
        
        // Clear previous lists
        buyList.innerHTML = '';
        sellList.innerHTML = '';
        holdList.innerHTML = '';
        
        // Show/hide sections based on content
        const hasAnyRecommendations = buyRecommendations.length > 0 || 
                                       sellRecommendations.length > 0 || 
                                       holdRecommendations.length > 0;
        
        summaryEmpty.style.display = hasAnyRecommendations ? 'none' : 'block';
        
        // Display buy recommendations
        if (buyRecommendations.length > 0) {
            summaryBuy.style.display = 'block';
            buyRecommendations.forEach((rec, idx) => {
                const li = document.createElement('li');
                li.style.cssText = 'padding: 0.5rem; background: rgba(76, 175, 80, 0.1); border-left: 3px solid var(--success-color); margin-bottom: 0.5rem; border-radius: 4px;';
                li.id = `buy-${rec.symbol}-${idx}`;
                
                // Calculate total price
                let detailsText = '';
                let totalPrice = '';
                if (rec.quantity && rec.price) {
                    const priceNum = parseFloat(rec.price.replace('$', ''));
                    const total = rec.quantity * priceNum;
                    detailsText = `${rec.quantity} shares @ ${rec.price} = $${total.toFixed(1)}`;
                    totalPrice = total.toFixed(2);
                } else if (rec.quantity) {
                    detailsText = `${rec.quantity} shares`;
                } else if (rec.price) {
                    detailsText = rec.price;
                }
                
                li.innerHTML = `
                    <div>
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.25rem;">
                            <span style="font-weight: 600; color: var(--success-color);">${rec.symbol}</span>
                            <div style="display: flex; align-items: center; gap: 0.5rem;">
                                ${detailsText ? `<span style="color: var(--text-secondary); font-size: 0.9rem;">${detailsText}</span>` : ''}
                                <button class="confirm-btn" data-action="buy" data-symbol="${rec.symbol}" data-quantity="${rec.quantity || 0}" data-price="${rec.price || ''}" data-total="${totalPrice}" style="padding: 0.4rem 1rem; background: var(--success-color); color: white; border: 1px solid rgba(255,255,255,0.2); border-radius: 6px; cursor: pointer; font-size: 0.9rem; font-weight: 600; transition: all 0.2s; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">Confirm</button>
                            </div>
                        </div>
                        ${rec.rationale ? `<div style="font-size: 0.85rem; color: var(--text-secondary); font-style: italic; opacity: 0.9; margin-top: 0.25rem;">${rec.rationale}</div>` : ''}
                    </div>
                `;
                buyList.appendChild(li);
            });
        } else {
            summaryBuy.style.display = 'none';
        }
        
        // Display sell recommendations
        if (sellRecommendations.length > 0) {
            summarySell.style.display = 'block';
            sellRecommendations.forEach((rec, idx) => {
                const li = document.createElement('li');
                li.style.cssText = 'padding: 0.5rem; background: rgba(255, 68, 68, 0.1); border-left: 3px solid var(--error-color); margin-bottom: 0.5rem; border-radius: 4px;';
                li.id = `sell-${rec.symbol}-${idx}`;
                
                // Calculate total price
                let detailsText = '';
                let totalPrice = '';
                if (rec.quantity && rec.price) {
                    const priceNum = parseFloat(rec.price.replace('$', ''));
                    const total = rec.quantity * priceNum;
                    detailsText = `${rec.quantity} shares @ ${rec.price} = $${total.toFixed(1)}`;
                    totalPrice = total.toFixed(2);
                } else if (rec.quantity) {
                    detailsText = `${rec.quantity} shares`;
                } else if (rec.price) {
                    detailsText = rec.price;
                }
                
                li.innerHTML = `
                    <div>
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.25rem;">
                            <span style="font-weight: 600; color: var(--error-color);">${rec.symbol}</span>
                            <div style="display: flex; align-items: center; gap: 0.5rem;">
                                ${detailsText ? `<span style="color: var(--text-secondary); font-size: 0.9rem;">${detailsText}</span>` : ''}
                                <button class="confirm-btn" data-action="sell" data-symbol="${rec.symbol}" data-quantity="${rec.quantity || 0}" data-price="${rec.price || ''}" data-total="${totalPrice}" style="padding: 0.4rem 1rem; background: var(--error-color); color: white; border: 1px solid rgba(255,255,255,0.2); border-radius: 6px; cursor: pointer; font-size: 0.9rem; font-weight: 600; transition: all 0.2s; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">Confirm</button>
                            </div>
                        </div>
                        ${rec.rationale ? `<div style="font-size: 0.85rem; color: var(--text-secondary); font-style: italic; opacity: 0.9; margin-top: 0.25rem;">${rec.rationale}</div>` : ''}
                    </div>
                `;
                sellList.appendChild(li);
            });
        } else {
            summarySell.style.display = 'none';
        }
        
        // Display hold recommendations
        if (holdRecommendations.length > 0) {
            summaryHold.style.display = 'block';
            holdRecommendations.forEach(rec => {
                const li = document.createElement('li');
                li.style.cssText = 'padding: 0.5rem; background: rgba(0, 212, 255, 0.1); border-left: 3px solid var(--accent-cyan); margin-bottom: 0.5rem; border-radius: 4px;';
                
                const quantityText = rec.quantity ? `${rec.quantity} shares` : '';
                
                li.innerHTML = `
                    <div>
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.25rem;">
                            <span style="font-weight: 600; color: var(--accent-cyan);">${rec.symbol}</span>
                            ${quantityText ? `<span style="color: var(--text-secondary); font-size: 0.9rem;">${quantityText}</span>` : ''}
                        </div>
                        ${rec.rationale ? `<div style="font-size: 0.85rem; color: var(--text-secondary); font-style: italic; opacity: 0.9;">${rec.rationale}</div>` : ''}
                    </div>
                `;
                holdList.appendChild(li);
            });
        } else {
            summaryHold.style.display = 'none';
        }
    }
    
    function attachConfirmListeners() {
        // Use event delegation - attach listener to parent containers
        document.querySelectorAll('.confirm-btn').forEach(btn => {
            btn.removeEventListener('click', handleConfirmClick);  // Remove old listeners
            btn.addEventListener('click', handleConfirmClick);
        });
    }
    
    async function handleConfirmClick(e) {
        const btn = e.target;
        const action = btn.dataset.action;
        const symbol = btn.dataset.symbol;
        const recommendedQuantity = parseInt(btn.dataset.quantity) || 0;
        const recommendedPrice = btn.dataset.price ? btn.dataset.price.replace('$', '') : '';
        
        // Store button reference for later
        btn._currentModalBtn = btn;
        
        if (action === 'buy') {
            openBuyModal(symbol, recommendedQuantity, recommendedPrice, btn);
        } else if (action === 'sell') {
            openSellModal(symbol, recommendedQuantity, recommendedPrice, btn);
        }
    }
    
    function openBuyModal(symbol, recommendedQty, recommendedPrice, btn) {
        buySymbol.textContent = symbol;
        buyRecommendedQty.textContent = recommendedQty;
        buyQuantity.value = recommendedQty;
        buyPrice.value = recommendedPrice;
        
        // Store button reference
        buyConfirmBtn._confirmBtn = btn;
        
        // Update total cost on input change
        updateBuyTotal();
        buyQuantity.addEventListener('input', updateBuyTotal);
        buyPrice.addEventListener('input', updateBuyTotal);
        
        buyModal.style.display = 'flex';
    }
    
    function updateBuyTotal() {
        const qty = parseInt(buyQuantity.value) || 0;
        const price = parseFloat(buyPrice.value) || 0;
        const total = qty * price;
        buyTotalCost.textContent = '$' + total.toFixed(2);
    }
    
    async function openSellModal(symbol, recommendedQty, recommendedPrice, btn) {
        sellSymbol.textContent = symbol;
        sellRecommendedQty.textContent = recommendedQty;
        sellPrice.value = recommendedPrice;
        
        // Store button reference
        sellConfirmBtn._confirmBtn = btn;
        
        // Get current holdings for this symbol
        if (!portfolioData || !portfolioData.positions || !portfolioData.positions[symbol]) {
            alert(`Error: You don't own any shares of ${symbol}`);
            return;
        }
        
        const currentHoldings = portfolioData.positions[symbol];
        sellCurrentHoldings.textContent = `${currentHoldings} shares`;
        
        // Populate quantity dropdown
        sellQuantity.innerHTML = '';
        for (let i = currentHoldings; i >= 1; i--) {
            const option = document.createElement('option');
            option.value = i;
            if (i === recommendedQty && i <= currentHoldings) {
                option.textContent = `${i} shares (AI recommends)`;
                option.selected = true;
            } else if (i === currentHoldings) {
                option.textContent = `${i} shares (All)`;
            } else {
                option.textContent = `${i} shares`;
            }
            sellQuantity.appendChild(option);
        }
        
        // Update total proceeds on input change
        updateSellTotal();
        sellQuantity.addEventListener('change', updateSellTotal);
        sellPrice.addEventListener('input', updateSellTotal);
        
        sellModal.style.display = 'flex';
    }
    
    function updateSellTotal() {
        const qty = parseInt(sellQuantity.value) || 0;
        const price = parseFloat(sellPrice.value) || 0;
        const total = qty * price;
        sellTotalProceeds.textContent = '$' + total.toFixed(2);
    }
    
    function closeBuyModal() {
        buyModal.style.display = 'none';
        buyQuantity.value = '';
        buyPrice.value = '';
        buyTotalCost.textContent = '$0.00';
    }
    
    function closeSellModal() {
        sellModal.style.display = 'none';
        sellQuantity.innerHTML = '';
        sellPrice.value = '';
        sellTotalProceeds.textContent = '$0.00';
    }
    
    async function executeBuyFromModal() {
        const symbol = buySymbol.textContent;
        const quantity = parseInt(buyQuantity.value);
        const price = parseFloat(buyPrice.value);
        const btn = buyConfirmBtn._confirmBtn;
        
        if (!quantity || quantity < 1) {
            alert('Please enter a valid quantity');
            return;
        }
        
        if (!price || price <= 0) {
            alert('Please enter a valid price');
            return;
        }
        
        buyConfirmBtn.disabled = true;
        buyConfirmBtn.textContent = 'Buying...';
        
        const agent = agentSelect.value;
        const date = dateSelect.value;
        
        try {
            await executeTrade(agent, 'buy', symbol, quantity, `$${price.toFixed(2)}`, date, btn);
            closeBuyModal();
        } catch (error) {
            buyConfirmBtn.disabled = false;
            buyConfirmBtn.textContent = 'Buy';
        }
    }
    
    async function executeSellFromModal() {
        const symbol = sellSymbol.textContent;
        const quantity = parseInt(sellQuantity.value);
        const price = parseFloat(sellPrice.value);
        const btn = sellConfirmBtn._confirmBtn;
        
        if (!quantity || quantity < 1) {
            alert('Please select a valid quantity');
            return;
        }
        
        if (!price || price <= 0) {
            alert('Please enter a valid price');
            return;
        }
        
        sellConfirmBtn.disabled = true;
        sellConfirmBtn.textContent = 'Selling...';
        
        const agent = agentSelect.value;
        const date = dateSelect.value;
        
        try {
            await executeTrade(agent, 'sell', symbol, quantity, `$${price.toFixed(2)}`, date, btn);
            closeSellModal();
            
            // Reload portfolio data after sell
            const portfolioResponse = await fetch('/api/real-trading/portfolio');
            if (portfolioResponse.ok) {
                portfolioData = await portfolioResponse.json();
                await updatePortfolioStats(portfolioData);
            }
        } catch (error) {
            sellConfirmBtn.disabled = false;
            sellConfirmBtn.textContent = 'Sell';
        }
    }
    
    // Modal event listeners
    buyCancelBtn.addEventListener('click', closeBuyModal);
    buyConfirmBtn.addEventListener('click', executeBuyFromModal);
    sellCancelBtn.addEventListener('click', closeSellModal);
    sellConfirmBtn.addEventListener('click', executeSellFromModal);
    
    // Close modals on backdrop click
    buyModal.addEventListener('click', (e) => {
        if (e.target === buyModal) closeBuyModal();
    });
    sellModal.addEventListener('click', (e) => {
        if (e.target === sellModal) closeSellModal();
    });
    
    async function executeTrade(agent, action, symbol, quantity, price, date, btn) {
        const originalText = btn.textContent;
        btn.disabled = true;
        btn.textContent = 'Executing...';
        
        try {
            // Parse price (remove $ sign)
            const priceNum = parseFloat(price.replace('$', ''));
            
            const response = await fetch('/api/real-trading/execute', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    agent: agent,
                    action: action,
                    symbol: symbol,
                    quantity: quantity,
                    price: priceNum,
                    date: date
                }),
            });
            
            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error || 'Failed to execute trade');
            }
            
            const data = await response.json();
            
            // Update button to show success and disable permanently
            btn.textContent = 'Confirmed';
            btn.disabled = true;
            btn.style.background = '#666';
            btn.style.cursor = 'not-allowed';
            btn.style.opacity = '0.6';
            
            // For BUY actions, update estimated cash for remaining recommendations
            if (action === 'buy' && data.trade && data.trade.cash_after !== undefined) {
                // Mark this buy as confirmed and update state
                markBuyConfirmed(symbol, data.trade.cash_after);
                
                // Update the Cash Available display at top of page
                const cashElement = document.getElementById('cash-available');
                if (cashElement) {
                    cashElement.textContent = '$' + data.trade.cash_after.toFixed(2);
                }
            }
            
            showStatus(`Trade executed successfully: ${action.toUpperCase()} ${quantity} ${symbol} @ $${priceNum}`, 'success');
            
            console.log('Trade executed:', data.trade);
            
        } catch (error) {
            console.error('Error executing trade:', error);
            showStatus(`Error: ${error.message}`, 'error');
            btn.disabled = false;
            btn.textContent = originalText;
        }
    }
    
    function showStatus(message, type) {
        const statusP = recommendationStatus.querySelector('p');
        statusP.textContent = message;
        
        if (type === 'error') {
            recommendationStatus.style.background = 'rgba(255, 68, 68, 0.1)';
            statusP.style.color = 'var(--error-color)';
        } else if (type === 'success') {
            recommendationStatus.style.background = 'rgba(76, 175, 80, 0.1)';
            statusP.style.color = 'var(--success-color)';
        } else {
            recommendationStatus.style.background = 'rgba(0, 212, 255, 0.1)';
            statusP.style.color = 'var(--accent-cyan)';
        }
        
        recommendationStatus.style.display = 'block';
    }
    
    // ============================================
    // AI Trading History
    // ============================================
    
    async function loadRecommendationHistory() {
        const historyLoading = document.getElementById('historyLoading');
        const historyEmpty = document.getElementById('historyEmpty');
        const historyList = document.getElementById('historyList');
        
        try {
            const response = await fetch('/api/real-trading/ai-recommendation-history');
            if (!response.ok) {
                throw new Error('Failed to fetch recommendation history');
            }
            
            const history = await response.json();
            
            historyLoading.style.display = 'none';
            
            if (!history || history.length === 0) {
                historyEmpty.style.display = 'block';
                return;
            }
            
            historyEmpty.style.display = 'none';
            
            // Render history entries
            historyList.innerHTML = '';
            history.forEach((entry, index) => {
                const entryElement = createHistoryEntry(entry, index);
                historyList.appendChild(entryElement);
            });
            
            // Expand first entry by default (most recent)
            if (history.length > 0) {
                setTimeout(() => {
                    // Expand main content
                    const firstContent = document.getElementById('historyContent0');
                    const firstExpandIcon = document.getElementById('expandIcon0');
                    if (firstContent && firstExpandIcon) {
                        firstContent.style.display = 'block';
                        firstExpandIcon.textContent = '▼';
                        
                        // Expand request section
                        const requestContent = document.getElementById('requestContent0');
                        const requestIcon = document.getElementById('requestIcon0');
                        if (requestContent && requestIcon) {
                            requestContent.style.display = 'block';
                            requestIcon.textContent = '▼';
                        }
                        
                        // Expand recommendation section
                        const recommendationContent = document.getElementById('recommendationContent0');
                        const recommendationIcon = document.getElementById('recommendationIcon0');
                        if (recommendationContent && recommendationIcon) {
                            recommendationContent.style.display = 'block';
                            recommendationIcon.textContent = '▼';
                        }
                    }
                }, 100);
            }
            
        } catch (error) {
            console.error('Error loading recommendation history:', error);
            historyLoading.innerHTML = '<span style="color: var(--error-color);">Failed to load history</span>';
        }
    }
    
    function createHistoryEntry(entry, index) {
        const container = document.createElement('div');
        container.style.cssText = `
            background: rgba(0, 0, 0, 0.2);
            border: 1px solid var(--border-color);
            border-radius: 8px;
            overflow: hidden;
        `;
        
        // Parse timestamp - use Danish timezone and 24-hour format
        const timestamp = new Date(entry.timestamp);
        const dateStr = timestamp.toLocaleDateString('da-DK', { 
            timeZone: 'Europe/Copenhagen',
            day: '2-digit',
            month: '2-digit', 
            year: 'numeric'
        });
        const timeStr = timestamp.toLocaleTimeString('da-DK', { 
            timeZone: 'Europe/Copenhagen',
            hour: '2-digit', 
            minute: '2-digit',
            hour12: false
        });
        
        // Create header (always visible, clickable)
        const header = document.createElement('div');
        header.style.cssText = `
            padding: 1rem 1.5rem;
            cursor: pointer;
            user-select: none;
            display: flex;
            justify-content: space-between;
            align-items: center;
            background: rgba(0, 0, 0, 0.1);
            transition: background 0.2s;
        `;
        
        header.addEventListener('mouseenter', () => {
            header.style.background = 'rgba(0, 0, 0, 0.3)';
        });
        
        header.addEventListener('mouseleave', () => {
            header.style.background = 'rgba(0, 0, 0, 0.1)';
        });
        
        // Left side: Date & Time & Agent on same line
        const leftSide = document.createElement('div');
        leftSide.innerHTML = `
            <div style="display: flex; align-items: center; gap: 0.75rem;">
                <span id="expandIcon${index}" style="color: var(--text-secondary); font-size: 0.9rem;">▶</span>
                <div style="color: var(--text-primary); font-weight: 600;">${dateStr} ${timeStr}</div>
                <div style="color: var(--accent-cyan); font-size: 0.85rem;">${entry.agent}</div>
            </div>
        `;
        
        // Right side: Stats and Type
        const rightSide = document.createElement('div');
        rightSide.style.cssText = 'display: flex; align-items: center; gap: 1.5rem;';
        
        const stats = document.createElement('div');
        stats.style.cssText = 'display: flex; gap: 1rem; font-size: 0.9rem;';
        stats.innerHTML = `
            <span style="color: #4caf50;">Buy: ${entry.buy_count || 0}</span>
            <span style="color: #ffffff;">Hold: ${entry.hold_count || 0}</span>
            <span style="color: #ff4444;">Sell: ${entry.sell_count || 0}</span>
        `;
        
        const typeBadge = document.createElement('span');
        typeBadge.style.cssText = `
            padding: 0.25rem 0.75rem;
            border-radius: 4px;
            font-size: 0.8rem;
            font-weight: 600;
            ${entry.type === 'Manual' 
                ? 'background: rgba(0, 212, 255, 0.2); color: var(--accent-cyan);' 
                : 'background: rgba(124, 58, 237, 0.2); color: #a78bfa;'}
        `;
        typeBadge.textContent = entry.type;
        
        rightSide.appendChild(stats);
        rightSide.appendChild(typeBadge);
        
        header.appendChild(leftSide);
        header.appendChild(rightSide);
        
        // Create expandable content
        const content = document.createElement('div');
        content.id = `historyContent${index}`;
        content.style.cssText = 'display: none; padding: 1.5rem; border-top: 1px solid var(--border-color);';
        
        // Request section
        const requestSection = document.createElement('div');
        requestSection.style.marginBottom = '1.5rem';
        
        const requestHeader = document.createElement('div');
        requestHeader.style.cssText = `
            display: flex;
            align-items: center;
            cursor: pointer;
            user-select: none;
            margin-bottom: 0.75rem;
        `;
        requestHeader.innerHTML = `
            <span id="requestIcon${index}" style="color: var(--text-secondary); font-size: 0.9rem; margin-right: 0.5rem;">▶</span>
            <h4 style="color: var(--text-secondary); margin: 0; font-size: 0.9rem;">Request</h4>
        `;
        
        const requestContent = document.createElement('div');
        requestContent.id = `requestContent${index}`;
        requestContent.style.cssText = `
            display: none;
            background: rgba(0, 0, 0, 0.3);
            border: 1px solid var(--border-color);
            border-radius: 6px;
            padding: 1rem;
            max-height: 300px;
            overflow-y: auto;
        `;
        requestContent.innerHTML = `<pre style="margin: 0; white-space: pre-wrap; font-size: 0.85rem; color: var(--text-secondary); font-family: 'Courier New', monospace;">${entry.request || 'No request data'}</pre>`;
        
        requestHeader.addEventListener('click', (e) => {
            e.stopPropagation();
            const isVisible = requestContent.style.display !== 'none';
            requestContent.style.display = isVisible ? 'none' : 'block';
            requestHeader.querySelector(`#requestIcon${index}`).textContent = isVisible ? '▶' : '▼';
        });
        
        requestSection.appendChild(requestHeader);
        requestSection.appendChild(requestContent);
        
        // Trading Summary section
        const tradingSummarySection = document.createElement('div');
        tradingSummarySection.style.marginBottom = '1.5rem';
        
        const tradingSummaryTitle = document.createElement('h4');
        tradingSummaryTitle.style.cssText = 'color: var(--accent-blue); margin-bottom: 1rem; font-size: 1rem;';
        tradingSummaryTitle.textContent = 'Trading Summary';
        
        const tradingSummaryContainer = document.createElement('div');
        tradingSummaryContainer.style.cssText = 'background: rgba(0, 0, 0, 0.2); border-radius: 8px; padding: 1.5rem;';
        
        // Parse structured data to get recommendations
        const structuredData = entry.structured_data || {};
        const recommendations = structuredData.recommendations || [];
        
        const buyRecs = recommendations.filter(r => r.action && r.action.toUpperCase() === 'BUY');
        const sellRecs = recommendations.filter(r => r.action && r.action.toUpperCase() === 'SELL');
        const holdRecs = recommendations.filter(r => r.action && r.action.toUpperCase() === 'HOLD');
        
        // Display buy recommendations
        if (buyRecs.length > 0) {
            const buySection = document.createElement('div');
            buySection.style.marginBottom = '1rem';
            
            const buyTitle = document.createElement('h5');
            buyTitle.style.cssText = 'color: var(--success-color); margin-bottom: 0.5rem; font-size: 1rem;';
            buyTitle.textContent = 'Buy Recommendations';
            
            const buyList = document.createElement('ul');
            buyList.style.cssText = 'list-style: none; padding: 0; margin: 0;';
            
            buyRecs.forEach((rec, recIdx) => {
                const li = document.createElement('li');
                li.style.cssText = 'padding: 0.5rem; background: rgba(76, 175, 80, 0.1); border-left: 3px solid var(--success-color); margin-bottom: 0.5rem; border-radius: 4px; cursor: pointer; transition: background 0.2s;';
                
                // Add hover event listeners for price chart tooltip
                li.addEventListener('mouseenter', (e) => {
                    li.style.background = 'rgba(76, 175, 80, 0.2)';
                    PriceTooltip.show(rec.symbol, e);
                });
                li.addEventListener('mousemove', PriceTooltip.updatePosition);
                li.addEventListener('mouseleave', () => {
                    li.style.background = 'rgba(76, 175, 80, 0.1)';
                    PriceTooltip.hide();
                });
                
                const priceNum = Number(rec.price) || 0;
                const quantityNum = parseInt(rec.quantity) || 0;
                const total = priceNum * quantityNum;
                const detailsText = `${quantityNum} shares @ $${priceNum.toFixed(2)} = $${total.toFixed(2)}`;
                
                li.innerHTML = `
                    <div>
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.25rem;">
                            <span style="font-weight: 600; color: var(--success-color);">${rec.symbol}</span>
                            <span style="color: var(--text-secondary); font-size: 0.9rem;">${detailsText}</span>
                        </div>
                        ${rec.reasoning ? `<div style="font-size: 0.85rem; color: var(--text-secondary); font-style: italic; opacity: 0.9; margin-top: 0.25rem;">${rec.reasoning}</div>` : ''}
                    </div>
                `;
                buyList.appendChild(li);
            });
            
            buySection.appendChild(buyTitle);
            buySection.appendChild(buyList);
            tradingSummaryContainer.appendChild(buySection);
        }
        
        // Display sell recommendations
        if (sellRecs.length > 0) {
            const sellSection = document.createElement('div');
            sellSection.style.marginBottom = '1rem';
            
            const sellTitle = document.createElement('h5');
            sellTitle.style.cssText = 'color: var(--error-color); margin-bottom: 0.5rem; font-size: 1rem;';
            sellTitle.textContent = 'Sell Recommendations';
            
            const sellList = document.createElement('ul');
            sellList.style.cssText = 'list-style: none; padding: 0; margin: 0;';
            
            sellRecs.forEach((rec, recIdx) => {
                const li = document.createElement('li');
                li.style.cssText = 'padding: 0.5rem; background: rgba(255, 68, 68, 0.1); border-left: 3px solid var(--error-color); margin-bottom: 0.5rem; border-radius: 4px; cursor: pointer; transition: background 0.2s;';
                
                // Add hover event listeners for price chart tooltip
                li.addEventListener('mouseenter', (e) => {
                    li.style.background = 'rgba(255, 68, 68, 0.2)';
                    PriceTooltip.show(rec.symbol, e);
                });
                li.addEventListener('mousemove', PriceTooltip.updatePosition);
                li.addEventListener('mouseleave', () => {
                    li.style.background = 'rgba(255, 68, 68, 0.1)';
                    PriceTooltip.hide();
                });
                
                const priceNum = Number(rec.price) || 0;
                const quantityNum = parseInt(rec.quantity) || 0;
                const total = priceNum * quantityNum;
                const detailsText = `${quantityNum} shares @ $${priceNum.toFixed(2)} = $${total.toFixed(2)}`;
                
                li.innerHTML = `
                    <div>
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.25rem;">
                            <span style="font-weight: 600; color: var(--error-color);">${rec.symbol}</span>
                            <span style="color: var(--text-secondary); font-size: 0.9rem;">${detailsText}</span>
                        </div>
                        ${rec.reasoning ? `<div style="font-size: 0.85rem; color: var(--text-secondary); font-style: italic; opacity: 0.9; margin-top: 0.25rem;">${rec.reasoning}</div>` : ''}
                    </div>
                `;
                sellList.appendChild(li);
            });
            
            sellSection.appendChild(sellTitle);
            sellSection.appendChild(sellList);
            tradingSummaryContainer.appendChild(sellSection);
        }
        
        // Display hold recommendations
        if (holdRecs.length > 0) {
            const holdSection = document.createElement('div');
            
            const holdTitle = document.createElement('h5');
            holdTitle.style.cssText = 'color: var(--accent-cyan); margin-bottom: 0.5rem; font-size: 1rem;';
            holdTitle.textContent = 'Hold Recommendations';
            
            const holdList = document.createElement('ul');
            holdList.style.cssText = 'list-style: none; padding: 0; margin: 0;';
            
            holdRecs.forEach((rec, recIdx) => {
                const li = document.createElement('li');
                li.style.cssText = 'padding: 0.5rem; background: rgba(0, 212, 255, 0.1); border-left: 3px solid var(--accent-cyan); margin-bottom: 0.5rem; border-radius: 4px; cursor: pointer; transition: background 0.2s;';
                
                // Add hover event listeners for price chart tooltip
                li.addEventListener('mouseenter', (e) => {
                    li.style.background = 'rgba(0, 212, 255, 0.2)';
                    PriceTooltip.show(rec.symbol, e);
                });
                li.addEventListener('mousemove', PriceTooltip.updatePosition);
                li.addEventListener('mouseleave', () => {
                    li.style.background = 'rgba(0, 212, 255, 0.1)';
                    PriceTooltip.hide();
                });
                
                const quantityNum = parseInt(rec.quantity) || 0;
                const detailsText = `${quantityNum} shares`;
                
                li.innerHTML = `
                    <div>
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.25rem;">
                            <span style="font-weight: 600; color: var(--accent-cyan);">${rec.symbol}</span>
                            <span style="color: var(--text-secondary); font-size: 0.9rem;">${detailsText}</span>
                        </div>
                        ${rec.reasoning ? `<div style="font-size: 0.85rem; color: var(--text-secondary); font-style: italic; opacity: 0.9; margin-top: 0.25rem;">${rec.reasoning}</div>` : ''}
                    </div>
                `;
                holdList.appendChild(li);
            });
            
            holdSection.appendChild(holdTitle);
            holdSection.appendChild(holdList);
            tradingSummaryContainer.appendChild(holdSection);
        }
        
        // Show empty message if no recommendations
        if (buyRecs.length === 0 && sellRecs.length === 0 && holdRecs.length === 0) {
            tradingSummaryContainer.innerHTML = '<div style="color: var(--text-secondary); text-align: center;">No specific trading actions identified</div>';
        }
        
        tradingSummarySection.appendChild(tradingSummaryTitle);
        tradingSummarySection.appendChild(tradingSummaryContainer);
        
        // Recommendation section
        const recommendationSection = document.createElement('div');
        
        const recommendationHeader = document.createElement('div');
        recommendationHeader.style.cssText = `
            display: flex;
            align-items: center;
            cursor: pointer;
            user-select: none;
            margin-bottom: 0.75rem;
        `;
        recommendationHeader.innerHTML = `
            <span id="recommendationIcon${index}" style="color: var(--text-secondary); font-size: 0.9rem; margin-right: 0.5rem;">▶</span>
            <h4 style="color: var(--text-secondary); margin: 0; font-size: 0.9rem;">Recommendation</h4>
        `;
        
        const recommendationContent = document.createElement('div');
        recommendationContent.id = `recommendationContent${index}`;
        recommendationContent.style.cssText = `
            display: none;
            background: rgba(0, 0, 0, 0.2);
            border: 1px solid var(--border-color);
            border-radius: 8px;
            padding: 1.5rem;
            max-height: 500px;
            overflow-y: auto;
        `;
        recommendationContent.innerHTML = `<div style="white-space: pre-wrap; line-height: 1.6; color: var(--text-secondary); font-size: 0.85rem; font-family: 'Courier New', monospace;">${entry.response || 'No recommendation data'}</div>`;
        
        recommendationHeader.addEventListener('click', (e) => {
            e.stopPropagation();
            const isVisible = recommendationContent.style.display !== 'none';
            recommendationContent.style.display = isVisible ? 'none' : 'block';
            recommendationHeader.querySelector(`#recommendationIcon${index}`).textContent = isVisible ? '▶' : '▼';
        });
        
        recommendationSection.appendChild(recommendationHeader);
        recommendationSection.appendChild(recommendationContent);
        
        content.appendChild(tradingSummarySection);
        content.appendChild(requestSection);
        content.appendChild(recommendationSection);
        
        // Toggle main expansion
        header.addEventListener('click', () => {
            const isVisible = content.style.display !== 'none';
            content.style.display = isVisible ? 'none' : 'block';
            header.querySelector(`#expandIcon${index}`).textContent = isVisible ? '▶' : '▼';
        });
        
        container.appendChild(header);
        container.appendChild(content);
        
        return container;
    }
    
    // Load history on page load
    loadRecommendationHistory();
    
    // Reload history after getting new recommendation
    const originalGetRecommendation = getRecommendationBtn.onclick;
    getRecommendationBtn.addEventListener('click', async function() {
        // Wait a bit after recommendation completes to reload history
        setTimeout(() => {
            loadRecommendationHistory();
        }, 1000);
    });
});
