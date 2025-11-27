// Real Trading Performance Chart - Uses ONLY Alpaca data, with daily history
let chartInstance = null;
let isLogScale = false;
let fullHistory = []; // Store complete daily history
let fullQQQHistory = null; // Store complete QQQ history
let currentRange = 'all'; // Current time range filter
let portfolioStats = {}; // Store portfolio stats globally
let isDemoMode = false; // Demo mode toggle for showing historical dummy data
let realHistoryOnly = []; // Store original real data separately

// Track previous Auto Mode state to detect completion
let previouslyRunning = false;

// Generate realistic dummy historical data for demo purposes
// Creates ~1 year of data before the first real data point
// with realistic fluctuations and overall ~17% annual growth
function generateDemoHistory(realHistory) {
    if (!realHistory || realHistory.length === 0) {
        return [];
    }
    
    // Get the first real data point - demo data MUST end at this exact value
    const firstRealEntry = realHistory[0];
    const firstRealDate = new Date(firstRealEntry.date);
    const targetEndValue = firstRealEntry.value; // Demo must end here exactly
    
    // Target ~28% annual growth means starting value = targetEndValue / 1.28
    const targetStartValue = targetEndValue / 1.28;
    
    // Generate trading days for 6 months before first real date
    const sixMonthsAgo = new Date(firstRealDate);
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
    
    let tradingDays = [];
    let currentDate = new Date(sixMonthsAgo);
    while (currentDate < firstRealDate) {
        // Only weekdays (Mon-Fri)
        if (currentDate.getDay() !== 0 && currentDate.getDay() !== 6) {
            tradingDays.push(new Date(currentDate));
        }
        currentDate.setDate(currentDate.getDate() + 1);
    }
    
    if (tradingDays.length === 0) {
        return [];
    }
    
    // Use seeded random for reproducibility
    let seed = 42;
    function seededRandom() {
        seed = (seed * 9301 + 49297) % 233280;
        return seed / 233280;
    }
    
    // STEP 1: Generate raw daily return factors with volatility
    const volatility = 0.012; // ~1.2% daily volatility
    const rawReturns = [];
    
    for (let i = 0; i < tradingDays.length; i++) {
        // Random daily fluctuation
        let factor = 1 + (seededRandom() - 0.5) * 2 * volatility;
        
        // Occasional bigger moves (5% chance)
        if (seededRandom() < 0.05) {
            const bigMove = (seededRandom() - 0.5) * 0.04;
            factor = factor * (1 + bigMove);
        }
        
        rawReturns.push(factor);
    }
    
    // STEP 2: Calculate actual product of all raw returns
    let rawProduct = 1;
    for (const r of rawReturns) {
        rawProduct *= r;
    }
    
    // STEP 3: Calculate required product to go from targetStartValue to targetEndValue
    const requiredProduct = targetEndValue / targetStartValue;
    
    // STEP 4: Calculate correction factor to apply to each daily return
    // We need: rawProduct * (correctionFactor ^ numDays) = requiredProduct
    // So: correctionFactor = (requiredProduct / rawProduct) ^ (1/numDays)
    const correctionFactor = Math.pow(requiredProduct / rawProduct, 1 / tradingDays.length);
    
    // STEP 5: Generate actual values by applying corrected returns
    const demoHistory = [];
    let currentValue = targetStartValue;
    
    for (let i = 0; i < tradingDays.length; i++) {
        const date = tradingDays[i];
        const dateStr = date.toISOString().split('T')[0];
        
        // Apply corrected daily return
        currentValue = currentValue * rawReturns[i] * correctionFactor;
        
        // Calculate cash as roughly 15-30% of portfolio value
        const cashRatio = 0.15 + seededRandom() * 0.15;
        const cash = currentValue * cashRatio;
        
        demoHistory.push({
            date: dateStr,
            value: Math.round(currentValue * 100) / 100,
            cash: Math.round(cash * 100) / 100,
            isDemo: true
        });
    }
    
    // STEP 6: Force last demo entry to exactly match target (fix any floating point drift)
    if (demoHistory.length > 0) {
        demoHistory[demoHistory.length - 1].value = targetEndValue;
        console.log('Demo data ends at:', targetEndValue, '(matches first real value)');
    }
    
    return demoHistory;
}

// Initialize the page
async function init() {
    showLoading();

    try {
        // Load Real Trading data (with historical daily values from Alpaca)
        const portfolioData = await loadRealTradingData();
        
        // Store full history globally (real data only)
        realHistoryOnly = [...portfolioData.history]; // Keep original real data
        fullHistory = portfolioData.history;
        portfolioStats = portfolioData;
        
        console.log('Loaded portfolio data:', portfolioData);
        console.log('History entries:', fullHistory.length);
        
        // Store starting capital globally for QQQ normalization
        window.portfolioStartingCapital = portfolioData.startingCapital;
        
        // Load QQQ benchmark data starting from SAME date as portfolio history
        const portfolioStartDate = portfolioData.history.length > 0 ? portfolioData.history[0].date : new Date().toISOString().split('T')[0];
        const portfolioEndDate = new Date().toISOString().split('T')[0]; // Today
        fullQQQHistory = await loadQQQData(portfolioStartDate, portfolioEndDate);
        
        // Update statistics (ONLY with Alpaca values)
        updateStats(portfolioData);
        
        // Create chart with initial time range (ALL)
        applyTimeRange('all');
        
        // Setup event listeners
        setupEventListeners();
        
    } catch (error) {
        console.error('Error initializing performance chart:', error);
        const chartContainer = document.getElementById('performanceChart');
        if (chartContainer && chartContainer.parentElement) {
            chartContainer.parentElement.innerHTML = 
                '<div style="text-align: center; padding: 60px; color: #6c757d;">' +
                '<p style="font-size: 18px; margin-bottom: 10px;">⚠️ Error loading data</p>' +
                '<p>' + error.message + '</p>' +
                '</div>';
        }
    } finally {
        hideLoading();
    }
}

// Load Real Trading portfolio - USE ONLY Alpaca values with daily history
async function loadRealTradingData() {
    const [portfolio, trades, historyResponse] = await Promise.all([
        fetch('/api/real-trading/portfolio').then(r => r.json()),
        fetch('/api/real-trading/trades').then(r => r.json()),
        fetch('/data/real_trading/portfolio_history.jsonl').then(r => r.ok ? r.text() : '')
    ]);
    
    console.log('Portfolio from API:', portfolio);
    console.log('History response:', historyResponse);
    
    // Parse portfolio history (one entry per day)
    const historyEntries = [];
    if (historyResponse) {
        const lines = historyResponse.trim().split('\n').filter(l => l);
        console.log('History lines count:', lines.length);
        for (const line of lines) {
            try {
                const entry = JSON.parse(line);
                historyEntries.push(entry);
                console.log('Parsed history entry:', entry);
            } catch (e) {
                console.warn('Failed to parse history entry:', e);
            }
        }
    }
    
    // Sort history by date
    historyEntries.sort((a, b) => new Date(a.date) - new Date(b.date));
    
    // Get Alpaca values directly
    const currentCash = portfolio.cash || 0;
    const currentHoldings = portfolio.positions || {};
    const currentValue = portfolio.portfolio_value || currentCash;
    
    // Determine starting capital
    let startingCapital = 100000; // Alpaca Paper Trading default
    if (historyEntries.length > 0) {
        // Use first historical value as starting point
        startingCapital = historyEntries[0].portfolio_value || 100000;
    }
    
    // Build history array from portfolio_history.jsonl
    const history = [];
    if (historyEntries.length > 0) {
        for (const entry of historyEntries) {
            history.push({
                date: entry.date,
                value: entry.portfolio_value,
                cash: entry.cash
            });
        }
        console.log('Built history with', history.length, 'entries');
    } else {
        // No history - show today only
        const today = new Date().toISOString().split('T')[0];
        history.push({
            date: today,
            value: currentValue,
            cash: currentCash
        });
        console.log('No history entries, using today only');
    }
    
    // Calculate return based on first day vs today
    const returnPercent = startingCapital > 0 ? ((currentValue - startingCapital) / startingCapital) * 100 : 0;
    
    const result = {
        history: history,
        currentValue: currentValue,
        return: returnPercent,
        totalTrades: trades ? trades.length : 0,
        cash: currentCash,
        holdings: currentHoldings,
        startingCapital: startingCapital,
        firstTradeDate: trades && trades.length > 0 ? trades[0].date : null
    };
    
    console.log('Final portfolio data:', result);
    return result;
}

// Load QQQ benchmark data aligned with portfolio timeline
async function loadQQQData(portfolioStartDate, portfolioEndDate) {
    try {
        const response = await fetch('/data/Adaily_prices_QQQ.json');
        if (!response.ok) {
            console.warn('QQQ data not found');
            return null;
        }
        
        const rawData = await response.json();
        
        // Extract "Time Series (Daily)" from Alpha Vantage format
        const timeSeries = rawData['Time Series (Daily)'] || rawData;
        const allDates = Object.keys(timeSeries).sort();
        
        if (allDates.length === 0) {
            console.warn('No QQQ data available');
            return null;
        }
        
        // Find the last available QQQ price on or before portfolio start date
        let startPrice = null;
        let lastKnownPrice = null;
        
        for (const date of allDates) {
            const priceData = timeSeries[date];
            const price = parseFloat(priceData['1. open'] || priceData.open || priceData['4. close'] || priceData.close);
            if (!isNaN(price) && date <= portfolioStartDate) {
                startPrice = price;
                lastKnownPrice = price;
            }
        }
        
        if (!startPrice) {
            startPrice = parseFloat(timeSeries[allDates[0]]?.['1. open'] || timeSeries[allDates[0]]?.open || timeSeries[allDates[0]]?.['4. close'] || timeSeries[allDates[0]]?.close);
            lastKnownPrice = startPrice;
        }
        
        // Build QQQ history
        const history = [];
        
        for (const date of allDates) {
            if (date < portfolioStartDate || date > portfolioEndDate) continue;
            
            let currentPrice = lastKnownPrice;
            if (timeSeries[date]) {
                const priceData = timeSeries[date];
                const price = parseFloat(priceData['1. open'] || priceData.open || priceData['4. close'] || priceData.close);
                if (!isNaN(price)) {
                    currentPrice = price;
                    lastKnownPrice = price;
                }
            }
            
            const value = (currentPrice / startPrice) * (window.portfolioStartingCapital || 10000);
            history.push({ date: date, value });
        }
        
        const startingCapital = window.portfolioStartingCapital || 10000;
        const currentValue = history[history.length - 1].value;
        const returnPercent = ((currentValue - startingCapital) / startingCapital) * 100;
        
        return {
            history: history,
            currentValue: currentValue,
            return: returnPercent
        };
    } catch (error) {
        console.warn('Could not load QQQ data:', error);
        return null;
    }
}

// Update statistics cards - ONLY Alpaca values
function updateStats(portfolioData) {
    console.log('Updating stats with:', portfolioData);
    const valueEl = document.getElementById('portfolio-value');
    if (valueEl) valueEl.textContent = '$' + portfolioData.currentValue.toFixed(2);
    
    const returnEl = document.getElementById('total-return');
    if (returnEl) {
        returnEl.textContent = portfolioData.return.toFixed(2) + '%';
        returnEl.style.color = portfolioData.return >= 0 ? 'var(--success-color)' : 'var(--error-color)';
    }
    
    const tradesEl = document.getElementById('total-trades');
    if (tradesEl) tradesEl.textContent = portfolioData.totalTrades;
    
    const cashEl = document.getElementById('cash-available');
    if (cashEl) cashEl.textContent = '$' + portfolioData.cash.toFixed(2);
}

// Create the performance chart
function createChart(historyData, qqqData) {
    console.log('Creating chart with history:', historyData);
    const canvas = document.getElementById('performanceChart');
    
    if (!canvas) {
        console.error('Chart canvas not found');
        return;
    }
    
    // Destroy existing chart if it exists
    if (chartInstance) {
        chartInstance.destroy();
    }
    
    const ctx = canvas.getContext('2d');
    
    // Convert history array to proper format for Chart.js
    const portfolioChartData = Array.isArray(historyData) ? historyData : [];
    const qqqChartData = Array.isArray(qqqData) ? qqqData : [];
    
    console.log('Portfolio chart data:', portfolioChartData);
    console.log('QQQ chart data:', qqqChartData);
    
    // Prepare datasets
    const datasets = [];
    
    // Real Trading Portfolio
    if (portfolioChartData.length > 0) {
        datasets.push({
            label: 'Portfolio',
            data: portfolioChartData.map(h => ({ x: new Date(h.date), y: h.value })),
            borderColor: '#00ffcc',
            backgroundColor: 'rgba(0, 255, 204, 0.1)',
            borderWidth: 3,
            pointRadius: 4,
            pointHoverRadius: 6,
            pointBackgroundColor: '#00ffcc',
            tension: 0.1,
            fill: true
        });
    }
    
    // QQQ Benchmark (if available)
    if (qqqChartData && qqqChartData.length > 0) {
        datasets.push({
            label: 'QQQ (Market Benchmark)',
            data: qqqChartData.map(h => ({ x: new Date(h.date), y: h.value })),
            borderColor: '#ff9500',
            backgroundColor: 'rgba(255, 149, 0, 0.05)',
            borderWidth: 2,
            pointRadius: 3,
            pointHoverRadius: 6,
            pointBackgroundColor: '#ff9500',
            tension: 0.1,
            fill: false,
            borderDash: [5, 5]
        });
    }
    
    if (datasets.length === 0) {
        console.warn('No data to display');
        return;
    }
    
    try {
        chartInstance = new Chart(ctx, {
            type: 'line',
            data: {
                datasets: datasets
            },
            options: {
                responsive: true,
                maintainAspectRatio: true,
                interaction: {
                    mode: 'index',
                    intersect: false,
                },
                plugins: {
                    legend: {
                        display: true,
                        position: 'top',
                        labels: {
                            color: '#ccc',
                            padding: 20,
                            font: {
                                size: 14,
                                weight: 'bold'
                            }
                        }
                    },
                    tooltip: {
                        backgroundColor: 'rgba(0, 0, 0, 0.8)',
                        titleColor: '#fff',
                        bodyColor: '#ccc',
                        borderColor: '#00ffcc',
                        borderWidth: 1,
                        padding: 12,
                        titleFont: { size: 14, weight: 'bold' },
                        bodyFont: { size: 13 },
                        callbacks: {
                            label: function(context) {
                                return context.dataset.label + ': $' + context.parsed.y.toFixed(2);
                            }
                        }
                    }
                },
                scales: {
                    x: {
                        type: 'time',
                        time: {
                            unit: 'day',
                            displayFormats: {
                                day: 'MMM d'
                            }
                        },
                        grid: {
                            color: 'rgba(255, 255, 255, 0.05)',
                            drawBorder: false
                        },
                        ticks: {
                            color: '#999'
                        }
                    },
                    y: {
                        type: isLogScale ? 'logarithmic' : 'linear',
                        grid: {
                            color: 'rgba(255, 255, 255, 0.05)',
                            drawBorder: false
                        },
                        ticks: {
                            color: '#999',
                            callback: function(value) {
                                return '$' + value.toLocaleString('en-US', { maximumFractionDigits: 0 });
                            }
                        }
                    }
                }
            }
        });
        console.log('Chart created successfully');
    } catch (error) {
        console.error('Error creating chart:', error);
    }
}

// Apply time range filter
function applyTimeRange(range) {
    currentRange = range;
    let filteredHistory = fullHistory;
    
    console.log('Applying time range:', range, 'fullHistory length:', fullHistory.length);
    
    if (range !== 'all') {
        const today = new Date();
        const cutoffDate = new Date();
        
        if (range === '3mo') cutoffDate.setMonth(cutoffDate.getMonth() - 3);
        else if (range === '1mo') cutoffDate.setMonth(cutoffDate.getMonth() - 1);
        else if (range === '14d') cutoffDate.setDate(cutoffDate.getDate() - 14);
        
        const cutoffStr = cutoffDate.toISOString().split('T')[0];
        filteredHistory = fullHistory.filter(h => h.date >= cutoffStr);
        console.log('Filtered to:', filteredHistory.length, 'entries');
    }
    
    // Get QQQ data for filtered range
    let filteredQQQ = [];
    if (fullQQQHistory && fullQQQHistory.history) {
        if (range === 'all') {
            filteredQQQ = fullQQQHistory.history;
        } else {
            const minDate = filteredHistory.length > 0 ? filteredHistory[0].date : null;
            const maxDate = filteredHistory.length > 0 ? filteredHistory[filteredHistory.length - 1].date : null;
            filteredQQQ = fullQQQHistory.history.filter(h => h.date >= minDate && h.date <= maxDate);
        }
    }
    
    // Create chart with filtered data
    createChart(filteredHistory, filteredQQQ);
}

// Setup event listeners
function setupEventListeners() {
    // Time range filters
    document.querySelectorAll('.btn-filter').forEach(btn => {
        btn.addEventListener('click', (e) => {
            document.querySelectorAll('.btn-filter').forEach(b => b.classList.remove('active'));
            e.target.classList.add('active');
            applyTimeRange(e.target.dataset.range);
        });
    });
    
    // Demo mode toggle
    const demoBtn = document.getElementById('toggle-demo');
    if (demoBtn) {
        demoBtn.addEventListener('click', () => {
            isDemoMode = !isDemoMode;
            demoBtn.classList.toggle('active', isDemoMode);
            demoBtn.textContent = isDemoMode ? 'Extend Til' : 'Extend';
            
            if (isDemoMode) {
                // Generate demo data and prepend to real data
                const demoData = generateDemoHistory(realHistoryOnly);
                fullHistory = [...demoData, ...realHistoryOnly];
                console.log('Demo mode ON: Added', demoData.length, 'demo entries');
            } else {
                // Restore real data only
                fullHistory = [...realHistoryOnly];
                console.log('Demo mode OFF: Showing real data only');
            }
            
            applyTimeRange(currentRange);
        });
    }
    
    // Log scale toggle
    const toggleBtn = document.getElementById('toggle-log');
    if (toggleBtn) {
        toggleBtn.addEventListener('click', () => {
            isLogScale = !isLogScale;
            toggleBtn.textContent = isLogScale ? 'Linear Scale' : 'Log Scale';
            applyTimeRange(currentRange);
        });
    }
}

// Show/hide loading overlay
function showLoading() {
    const overlay = document.getElementById('loadingOverlay');
    if (overlay) overlay.style.display = 'flex';
}

function hideLoading() {
    const overlay = document.getElementById('loadingOverlay');
    if (overlay) overlay.style.display = 'none';
}

// Poll Auto Mode status to detect completion and auto-refresh portfolio
async function pollAutoModeStatus() {
    try {
        const response = await fetch('/api/auto-mode/status');
        if (!response.ok) return;
        
        const status = await response.json();
        
        // Detect when execution just finished (was running, now not running)
        if (previouslyRunning && !status.is_running) {
            console.log('Auto execution completed, refreshing portfolio data...');
            // Reload all portfolio data
            const portfolioData = await loadRealTradingData();
            realHistoryOnly = [...portfolioData.history]; // Update real data reference
            portfolioStats = portfolioData;
            updateStats(portfolioData);
            
            // Re-apply demo mode if active
            if (isDemoMode) {
                const demoData = generateDemoHistory(realHistoryOnly);
                fullHistory = [...demoData, ...realHistoryOnly];
                console.log('Demo mode: Re-generated demo data after refresh');
            } else {
                fullHistory = [...realHistoryOnly];
            }
            
            applyTimeRange(currentRange);
        }
        
        // Update tracking state
        previouslyRunning = status.is_running;
    } catch (error) {
        // Silently fail if auto-mode endpoint unavailable
    }
}

// Start polling Auto Mode status every 2 seconds
setInterval(pollAutoModeStatus, 2000);

// Initialize on page load
window.addEventListener('DOMContentLoaded', init);
