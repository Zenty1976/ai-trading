// Real Trading Performance Chart
let chartInstance = null;
let isLogScale = false;
let fullHistory = []; // Store complete daily history
let fullQQQHistory = null; // Store complete QQQ history
let currentRange = 'all'; // Current time range filter

// Initialize the page
async function init() {
    showLoading();

    try {
        // Load Real Trading data
        const portfolioData = await loadRealTradingData();
        
        // Store full history globally
        fullHistory = portfolioData.history;
        
        // Store starting capital globally for QQQ normalization
        window.portfolioStartingCapital = portfolioData.startingCapital;
        
        // Load QQQ benchmark data starting from SAME date as portfolio history
        // This ensures QQQ and portfolio both start with same baseline value
        const portfolioStartDate = portfolioData.history[0].date;
        const portfolioEndDate = new Date().toISOString().split('T')[0]; // Today
        fullQQQHistory = await loadQQQData(portfolioStartDate, portfolioEndDate);
        
        // Update statistics
        updateStats(portfolioData);
        
        // Create chart with initial time range (ALL)
        applyTimeRange('all');
        
        // Setup event listeners
        setupEventListeners();
        
    } catch (error) {
        console.error('Error initializing performance chart:', error);
        document.getElementById('performanceChart').parentElement.innerHTML = 
            '<div style="text-align: center; padding: 60px; color: #6c757d;">' +
            '<p style="font-size: 18px; margin-bottom: 10px;">⚠️ Error loading data</p>' +
            '<p>' + error.message + '</p>' +
            '</div>';
    } finally {
        hideLoading();
    }
}

// Load Real Trading portfolio and calculate value over time
async function loadRealTradingData() {
    const [portfolio, trades] = await Promise.all([
        fetch('/api/real-trading/portfolio').then(r => r.json()),
        fetch('/api/real-trading/trades').then(r => r.json())
    ]);
    
    // Calculate starting capital by working backwards from current portfolio state
    let startingCapital;
    if (trades && trades.length > 0) {
        // Start with current portfolio value and work backwards through trades
        let cash = portfolio.cash;
        let holdings = {...(portfolio.positions || {})};
        
        // Sort trades reverse chronologically (newest first)
        const reversedTrades = [...trades].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
        
        // Reverse each trade to get back to starting capital
        for (const trade of reversedTrades) {
            if (trade.action === 'buy') {
                // Undo buy: remove from holdings, add cash back
                cash += trade.total;
                holdings[trade.symbol] = (holdings[trade.symbol] || 0) - trade.quantity;
                if (holdings[trade.symbol] <= 0) {
                    delete holdings[trade.symbol];
                }
            } else if (trade.action === 'sell') {
                // Undo sell: add back to holdings, remove cash
                cash -= trade.total;
                holdings[trade.symbol] = (holdings[trade.symbol] || 0) + trade.quantity;
            }
        }
        
        // Starting capital should be just cash (all holdings should be sold at this point)
        startingCapital = cash;
        
        // If calculation seems wrong, fall back to $100,000 (standard Alpaca Paper Trading amount)
        if (isNaN(startingCapital) || startingCapital <= 0 || startingCapital > 200000) {
            console.warn('⚠️ Starting capital calculation failed, using default $100,000');
            startingCapital = 100000;
        }
    } else {
        // No trades yet - use current cash from portfolio as starting capital
        startingCapital = portfolio.cash || 100000;
    }
    
    if (!trades || trades.length === 0) {
        // No trades yet - show starting capital from beginning of current year
        const currentYear = new Date().getFullYear();
        const baselineDate = `${currentYear}-01-01`;
        
        return {
            history: [{
                date: baselineDate,
                value: startingCapital,
                cash: startingCapital,
                holdingsValue: 0
            }],
            currentValue: startingCapital,
            return: 0,
            totalTrades: 0,
            cash: portfolio.cash,
            holdings: portfolio.positions || {},
            startingCapital: startingCapital,
            firstTradeDate: null
        };
    }
    
    // Sort trades by timestamp to ensure correct execution order
    trades.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
    
    // Calculate portfolio value over time
    const history = [];
    let cash = startingCapital;
    let holdings = {};
    
    // Get all unique symbols from trades
    const symbols = [...new Set(trades.map(t => t.symbol))];
    
    // Pre-load all price data at once
    const priceCache = {};
    await Promise.all(symbols.map(async (symbol) => {
        try {
            const response = await fetch(`/data/daily_prices_${symbol}.json`);
            if (response.ok) {
                const rawData = await response.json();
                // Parse Alpha Vantage format: extract "Time Series (Daily)" and normalize keys
                const timeSeries = rawData['Time Series (Daily)'] || rawData;
                const normalizedPrices = {};
                
                for (const [date, priceData] of Object.entries(timeSeries)) {
                    // Handle both formats: "1. open" or "open"
                    normalizedPrices[date] = {
                        open: parseFloat(priceData['1. open'] || priceData.open || priceData.Open),
                        close: parseFloat(priceData['4. close'] || priceData.close || priceData.Close),
                        high: parseFloat(priceData['2. high'] || priceData.high || priceData.High),
                        low: parseFloat(priceData['3. low'] || priceData.low || priceData.Low)
                    };
                }
                
                priceCache[symbol] = normalizedPrices;
            } else {
                console.warn(`No price data for ${symbol}`);
                priceCache[symbol] = {};
            }
        } catch (err) {
            console.warn(`Could not load prices for ${symbol}:`, err);
            priceCache[symbol] = {};
        }
    }));
    
    // Helper to get price with carry-forward logic
    const lastKnownPrices = {};
    
    function getPrice(symbol, date) {
        const prices = priceCache[symbol];
        if (!prices) return null;
        
        // Try to get price for this exact date
        const exactPrice = prices[date]?.open || prices[date]?.close;
        if (exactPrice) {
            lastKnownPrices[symbol] = exactPrice;
            return exactPrice;
        }
        
        // If no price for this date, look backwards to find most recent price before this date
        const allDates = Object.keys(prices).sort();
        for (let i = allDates.length - 1; i >= 0; i--) {
            if (allDates[i] <= date) {
                const historicalPrice = prices[allDates[i]]?.close || prices[allDates[i]]?.open;
                if (historicalPrice) {
                    lastKnownPrices[symbol] = historicalPrice;
                    return historicalPrice;
                }
            }
        }
        
        // If still no price found, use last known from previous iteration
        return lastKnownPrices[symbol] || null;
    }
    
    // Build daily history from day before first trade to today
    // Use the 'date' field which contains the simulated trading date
    const tradeDates = [...new Set(trades.map(t => t.date))].sort();
    const firstTradeDate = tradeDates[0]; // Store first trade date for QQQ alignment
    
    // Start one day before first trade, end today
    const startDate = new Date(tradeDates[0]);
    startDate.setDate(startDate.getDate() - 1); // One day before first trade
    
    const endDate = new Date(); // Today
    
    const allDates = [];
    for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
        allDates.push(d.toISOString().split('T')[0]);
    }
    
    // Process each date
    for (const date of allDates) {
        // Apply all trades for this date (using simulated date field)
        const todayTrades = trades.filter(t => t.date === date);
        
        for (const trade of todayTrades) {
            if (trade.action === 'buy') {
                cash -= trade.price * trade.quantity;
                holdings[trade.symbol] = (holdings[trade.symbol] || 0) + trade.quantity;
            } else if (trade.action === 'sell') {
                cash += trade.price * trade.quantity;
                holdings[trade.symbol] = (holdings[trade.symbol] || 0) - trade.quantity;
                if (holdings[trade.symbol] <= 0) {
                    delete holdings[trade.symbol];
                }
            }
        }
        
        // Calculate total value (cash + current market value of holdings)
        let holdingsValue = 0;
        
        for (const [symbol, quantity] of Object.entries(holdings)) {
            // Get market price for this date (with carry-forward for weekends/holidays)
            let price = getPrice(symbol, date);
            
            if (!price) {
                // Fallback 1: Try to find most recent trade price for this symbol up to this date
                const recentTrades = trades.filter(t => t.symbol === symbol && t.date <= date);
                if (recentTrades.length > 0) {
                    // Use the most recent trade price
                    const mostRecent = recentTrades[recentTrades.length - 1];
                    price = mostRecent.price;
                }
            }
            
            if (price) {
                holdingsValue += price * quantity;
            }
        }
        
        const totalValue = cash + holdingsValue;
        
        history.push({
            date: date,
            value: totalValue,
            cash: cash,
            holdingsValue: holdingsValue
        });
    }
    
    // Use actual portfolio data for current state (more reliable than calculated)
    const currentCash = portfolio.cash;
    const currentHoldings = portfolio.positions || {};
    
    // Use Alpaca synced portfolio_value if available, otherwise calculate
    let currentValue;
    if (portfolio.portfolio_value && portfolio.portfolio_value > 0) {
        // Use Alpaca synced value (most accurate)
        currentValue = portfolio.portfolio_value;
    } else {
        // Calculate current holdings value using latest prices (fallback)
        let currentHoldingsValue = 0;
        for (const [symbol, quantity] of Object.entries(currentHoldings)) {
            const prices = priceCache[symbol];
            if (prices) {
                const dates = Object.keys(prices).sort();
                if (dates.length > 0) {
                    const latestDate = dates[dates.length - 1];
                    const price = prices[latestDate]?.close || prices[latestDate]?.open;
                    if (price) {
                        currentHoldingsValue += price * quantity;
                    }
                }
            }
        }
        currentValue = currentCash + currentHoldingsValue;
    }
    
    const returnPercent = ((currentValue - startingCapital) / startingCapital) * 100;
    
    return {
        history: history,
        currentValue: currentValue,
        return: returnPercent,
        totalTrades: trades.length,
        cash: currentCash,
        holdings: currentHoldings,
        startingCapital: startingCapital,
        firstTradeDate: firstTradeDate
    };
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
            // No historical data before start date, use first available
            const firstDate = allDates[0];
            const priceData = timeSeries[firstDate];
            startPrice = parseFloat(priceData['1. open'] || priceData.open || priceData['4. close'] || priceData.close);
            lastKnownPrice = startPrice;
        }
        
        if (!startPrice || isNaN(startPrice)) {
            console.warn('Could not determine QQQ start price');
            return null;
        }
        
        // Build daily history from portfolio start to end, with carry-forward pricing
        const history = [];
        const startDate = new Date(portfolioStartDate);
        const endDate = new Date(portfolioEndDate);
        
        for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
            const dateStr = d.toISOString().split('T')[0];
            
            // Use exact price if available, otherwise carry forward last known price
            let currentPrice = lastKnownPrice;
            if (timeSeries[dateStr]) {
                const priceData = timeSeries[dateStr];
                const price = parseFloat(priceData['1. open'] || priceData.open || priceData['4. close'] || priceData.close);
                if (!isNaN(price)) {
                    currentPrice = price;
                    lastKnownPrice = price;
                }
            }
            
            const value = (currentPrice / startPrice) * (window.portfolioStartingCapital || 10000);
            history.push({ date: dateStr, value });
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

// Update statistics cards
function updateStats(portfolioData) {
    document.getElementById('portfolio-value').textContent = 
        '$' + portfolioData.currentValue.toFixed(2);
    
    const returnEl = document.getElementById('total-return');
    returnEl.textContent = portfolioData.return.toFixed(2) + '%';
    returnEl.style.color = portfolioData.return >= 0 ? 'var(--success-color)' : 'var(--error-color)';
    
    document.getElementById('total-trades').textContent = portfolioData.totalTrades;
    document.getElementById('cash-available').textContent = '$' + portfolioData.cash.toFixed(2);
}

// Create the performance chart
function createChart(portfolioData, qqqData) {
    const ctx = document.getElementById('performanceChart').getContext('2d');
    
    // Destroy existing chart if it exists
    if (chartInstance) {
        chartInstance.destroy();
    }
    
    // Prepare datasets
    const datasets = [];
    
    // Real Trading Portfolio
    datasets.push({
        label: 'Portfolio',
        data: portfolioData.history.map(h => ({ x: h.date, y: h.value })),
        borderColor: '#00ffcc',
        backgroundColor: 'rgba(0, 255, 204, 0.1)',
        borderWidth: 3,
        pointRadius: 0,
        pointHoverRadius: 6,
        tension: 0.1,
        fill: true
    });
    
    // QQQ Benchmark (if available)
    if (qqqData) {
        datasets.push({
            label: 'QQQ (Market Benchmark)',
            data: qqqData.history.map(h => ({ x: h.date, y: h.value })),
            borderColor: '#ff9500',
            backgroundColor: 'rgba(255, 149, 0, 0.05)',
            borderWidth: 2,
            pointRadius: 0,
            pointHoverRadius: 6,
            tension: 0.1,
            fill: false,
            borderDash: [5, 5]
        });
    }
    
    // Create chart
    chartInstance = new Chart(ctx, {
        type: 'line',
        data: { datasets },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
                intersect: false,
                mode: 'index'
            },
            plugins: {
                legend: {
                    display: true,
                    position: 'top',
                    labels: {
                        color: '#ffffff',
                        font: {
                            size: 14,
                            weight: '500'
                        },
                        usePointStyle: true,
                        padding: 20
                    }
                },
                tooltip: {
                    backgroundColor: 'rgba(26, 34, 56, 0.95)',
                    titleColor: '#00ffcc',
                    bodyColor: '#ffffff',
                    borderColor: '#2d3748',
                    borderWidth: 1,
                    padding: 12,
                    displayColors: true,
                    callbacks: {
                        title: function(context) {
                            // Show only date, not time
                            const date = new Date(context[0].parsed.x);
                            return date.toLocaleDateString('da-DK', { 
                                year: 'numeric', 
                                month: 'short', 
                                day: 'numeric' 
                            });
                        },
                        label: function(context) {
                            const value = context.parsed.y;
                            const initialValue = window.portfolioStartingCapital || 10000;
                            const returnPercent = ((value - initialValue) / initialValue * 100).toFixed(2);
                            return `${context.dataset.label}: $${value.toFixed(2)} (${returnPercent}%)`;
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
                        color: '#a0aec0',
                        font: {
                            size: 12
                        }
                    }
                },
                y: {
                    type: isLogScale ? 'logarithmic' : 'linear',
                    beginAtZero: false,
                    grid: {
                        color: 'rgba(255, 255, 255, 0.05)',
                        drawBorder: false
                    },
                    ticks: {
                        color: '#a0aec0',
                        font: {
                            size: 12
                        },
                        callback: function(value) {
                            return '$' + value.toFixed(0);
                        }
                    }
                }
            }
        }
    });
}

// Apply time range filter
function applyTimeRange(range) {
    currentRange = range;
    
    // Calculate cutoff date based on range
    let cutoffDate = null;
    const today = new Date();
    
    if (range !== 'all') {
        cutoffDate = new Date(today);
        switch(range) {
            case '3mo':
                cutoffDate.setMonth(cutoffDate.getMonth() - 3);
                break;
            case '1mo':
                cutoffDate.setMonth(cutoffDate.getMonth() - 1);
                break;
            case '14d':
                cutoffDate.setDate(cutoffDate.getDate() - 14);
                break;
        }
    }
    
    // Filter history
    const filteredHistory = cutoffDate 
        ? fullHistory.filter(h => new Date(h.date) >= cutoffDate)
        : fullHistory;
    
    // Filter and renormalize QQQ history if available
    let filteredQQQ = null;
    if (fullQQQHistory && filteredHistory.length > 0) {
        const filteredQQQHistory = cutoffDate
            ? fullQQQHistory.history.filter(h => new Date(h.date) >= cutoffDate)
            : fullQQQHistory.history;
        
        if (filteredQQQHistory.length > 0) {
            // Renormalize QQQ to start at same value as filtered portfolio period
            const qqqStartValue = filteredQQQHistory[0].value;
            const portfolioStartValue = filteredHistory[0].value;
            
            const renormalizedHistory = filteredQQQHistory.map(h => ({
                date: h.date,
                value: (h.value / qqqStartValue) * portfolioStartValue
            }));
            
            filteredQQQ = {
                history: renormalizedHistory,
                currentValue: renormalizedHistory[renormalizedHistory.length - 1].value,
                return: ((renormalizedHistory[renormalizedHistory.length - 1].value - portfolioStartValue) / portfolioStartValue) * 100
            };
        }
    }
    
    // Update chart
    const portfolioData = {
        history: filteredHistory,
        currentValue: fullHistory[fullHistory.length - 1].value,
        return: ((fullHistory[fullHistory.length - 1].value - window.portfolioStartingCapital) / window.portfolioStartingCapital) * 100,
        totalTrades: 0, // Not used in chart
        cash: 0, // Not used in chart
        holdings: {} // Not used in chart
    };
    
    createChart(portfolioData, filteredQQQ);
    
    // Update active button state
    document.querySelectorAll('.btn-filter').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.range === range);
    });
}

// Setup event listeners
function setupEventListeners() {
    const toggleLogBtn = document.getElementById('toggle-log');
    
    if (toggleLogBtn) {
        toggleLogBtn.addEventListener('click', () => {
            isLogScale = !isLogScale;
            toggleLogBtn.textContent = isLogScale ? 'Logarithmic Scale' : 'Linear Scale';
            
            if (chartInstance) {
                chartInstance.options.scales.y.type = isLogScale ? 'logarithmic' : 'linear';
                chartInstance.update();
            }
        });
    }
    
    // Time range filter buttons
    document.querySelectorAll('.btn-filter').forEach(btn => {
        btn.addEventListener('click', () => {
            applyTimeRange(btn.dataset.range);
        });
    });
}

// Show loading overlay
function showLoading() {
    const overlay = document.getElementById('loadingOverlay');
    if (overlay) overlay.style.display = 'flex';
}

// Hide loading overlay
function hideLoading() {
    const overlay = document.getElementById('loadingOverlay');
    if (overlay) overlay.style.display = 'none';
}

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', init);
