document.addEventListener('DOMContentLoaded', () => {
    // Theme Logic
    const themeToggle = document.getElementById('theme-toggle');

    const applyTheme = (theme) => {
        document.body.setAttribute('data-theme', theme);
        chrome.storage.local.set({ theme });
    };

    chrome.storage.local.get(['theme'], (result) => {
        const theme = result.theme || 'dark';
        applyTheme(theme);
    });

    themeToggle.addEventListener('click', () => {
        const currentTheme = document.body.getAttribute('data-theme') || 'dark';
        const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
        applyTheme(newTheme);
    });

    // Tabs Logic
    const tabBtns = document.querySelectorAll('.tab-btn');
    const tabContents = document.querySelectorAll('.tab-content');

    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const tabName = btn.getAttribute('data-tab');
            if (!tabName) return;

            tabBtns.forEach(b => b.classList.remove('active'));
            tabContents.forEach(c => c.classList.remove('active'));

            btn.classList.add('active');
            const targetContent = document.getElementById(tabName);
            if (targetContent) targetContent.classList.add('active');
        });
    });

    // AI Params Toggle
    const toggleAiParams = document.getElementById('toggle-ai-params');
    const aiParamsContainer = document.getElementById('ai-params');

    if (toggleAiParams && aiParamsContainer) {
        toggleAiParams.addEventListener('click', () => {
            aiParamsContainer.classList.toggle('active');
            toggleAiParams.textContent = aiParamsContainer.classList.contains('active') ? 'Close Params' : 'AI Params';
        });
    }

    // Expand to Full Screen
    const expandBtn = document.getElementById('expand-btn');
    if (expandBtn) {
        expandBtn.addEventListener('click', () => {
            chrome.tabs.create({ url: chrome.runtime.getURL('popup.html') });
        });

        // Check if already in a full tab
        if (window.innerWidth > 600) {
            document.body.classList.add('full-screen');
            expandBtn.style.display = 'none';
        }
    }

    // API Tester Logic
    const sendBtn = document.getElementById('send-btn');
    const reqMethod = document.getElementById('request-method');
    const reqUrl = document.getElementById('request-url');
    const reqHeaders = document.getElementById('request-headers');
    const reqBody = document.getElementById('request-body');
    const responseViewer = document.getElementById('response-viewer');
    const statusCodeDisplay = document.getElementById('status-code');
    const responseTimeDisplay = document.getElementById('response-time');

    sendBtn.addEventListener('click', async () => {
        // Reset state
        sendBtn.disabled = true;
        responseViewer.textContent = 'Preparing request...';
        statusCodeDisplay.textContent = '---';
        statusCodeDisplay.className = 'status-code';
        responseTimeDisplay.textContent = '0';

        const url = reqUrl.value.trim();
        if (!url) {
            alert('Please enter a URL');
            sendBtn.disabled = false;
            return;
        }

        const method = reqMethod.value;
        let headers = {};
        try {
            const hValue = reqHeaders.value.trim();
            if (hValue && hValue !== '{}') {
                headers = JSON.parse(hValue);
            }
        } catch (e) {
            alert('Invalid Headers JSON format. Please use {"key": "value"}');
            sendBtn.disabled = false;
            return;
        }

        const startTime = performance.now();
        responseViewer.textContent = 'Sending request...';

        try {
            const options = {
                method,
                headers
            };

            const bValue = reqBody.value.trim();
            if (method !== 'GET' && method !== 'HEAD' && bValue) {
                options.body = bValue;
            }

            const response = await fetch(url, options);
            const endTime = performance.now();
            const duration = Math.round(endTime - startTime);

            const status = response.status;
            statusCodeDisplay.textContent = status;
            statusCodeDisplay.className = 'status-code ' + (status >= 200 && status < 300 ? 'success' : 'error');
            responseTimeDisplay.textContent = duration;

            const responseData = await response.text();
            let parsedData = responseData;
            try {
                parsedData = JSON.parse(responseData);
                responseViewer.textContent = JSON.stringify(parsedData, null, 2);
            } catch (e) {
                responseViewer.textContent = responseData;
            }

            // Save to history
            saveHistory({
                url,
                method,
                status,
                timestamp: new Date().toISOString()
            });

            // Handle non-OK responses with better info
            if (!response.ok) {
                statusCodeDisplay.className = 'status-code error';
                if (parsedData.error) {
                    responseViewer.textContent = `Error: ${parsedData.error}\n\nFull Response:\n${JSON.stringify(parsedData, null, 2)}`;
                }
            }

        } catch (error) {
            responseViewer.textContent = 'Error: ' + error.message;
            statusCodeDisplay.textContent = 'ERR';
            statusCodeDisplay.className = 'status-code error';
        } finally {
            sendBtn.disabled = false;
        }
    });

    // History Logic
    function saveHistory(item) {
        chrome.storage.local.get(['history'], (result) => {
            const history = result.history || [];
            history.unshift(item);
            // Keep only last 20
            chrome.storage.local.set({ history: history.slice(0, 20) }, renderHistory);
        });
    }

    function renderHistory() {
        const historyList = document.getElementById('history-list');
        chrome.storage.local.get(['history'], (result) => {
            const history = result.history || [];
            if (history.length === 0) {
                historyList.innerHTML = '<p style="text-align: center; color: var(--text-secondary); margin-top: 2rem;">No history yet.</p>';
                return;
            }

            historyList.innerHTML = history.map(item => `
        <div class="history-item">
          <div>
            <span class="history-method method-${item.method}">${item.method}</span>
            <span style="margin-left: 8px; color: var(--text-primary); text-overflow: ellipsis;">${item.url.substring(0, 40)}${item.url.length > 40 ? '...' : ''}</span>
          </div>
          <span class="status-code ${item.status >= 200 && item.status < 300 ? 'success' : 'error'}">${item.status}</span>
        </div>
      `).join('');
        });
    }

    // AI Playground Pre-fill
    const aiCards = document.querySelectorAll('.ai-card');
    aiCards.forEach(card => {
        card.addEventListener('click', () => {
            const apiType = card.getAttribute('data-api');

            // Switch to Tester Tab
            document.querySelector('[data-tab="tester"]').click();

            // Reset UI State for the new API
            responseViewer.textContent = 'Select an API and click Send...';
            statusCodeDisplay.textContent = '---';
            statusCodeDisplay.className = 'status-code';
            responseTimeDisplay.textContent = '0';

            chrome.storage.local.get([
                'hfToken', 'geminiKey', 'openaiKey', 'groqKey', 'deepseekKey',
                'anthropicKey', 'openrouterKey', 'togetherKey', 'cohereKey',
                'elevenlabsKey', 'stabilityKey', 'omdbKey', 'tmdbKey',
                'geniusKey', 'spotifyKey', 'newsapiKey', 'pexelsKey', 'unsplashKey',
                'defaultEndpoint'
            ], (result) => {
                if (apiType === 'gemini') {
                    const key = result.geminiKey || "";
                    reqUrl.value = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${key}`;
                    reqMethod.value = 'POST';
                    reqHeaders.value = JSON.stringify({ "Content-Type": "application/json" }, null, 2);
                    reqBody.value = JSON.stringify({
                        "contents": [{ "parts": [{ "text": "Explain quantum computing in one sentence." }] }]
                    }, null, 2);
                    if (!key) alert("Note: No Gemini Key found in Settings.");
                } else if (apiType === 'openai') {
                    const key = result.openaiKey || "";
                    reqUrl.value = 'https://api.openai.com/v1/chat/completions';
                    reqMethod.value = 'POST';
                    reqHeaders.value = JSON.stringify({
                        "Authorization": `Bearer ${key || 'YOUR_OPENAI_KEY'}`,
                        "Content-Type": "application/json"
                    }, null, 2);
                    reqBody.value = JSON.stringify({
                        "model": "gpt-4o",
                        "messages": [{ "role": "user", "content": "Hello!" }]
                    }, null, 2);
                    if (!key) alert("Note: No OpenAI Key found in Settings.");
                } else if (apiType === 'hugging-face') {
                    const token = result.hfToken || "";
                    reqUrl.value = 'https://api-inference.huggingface.co/models/facebook/bart-large-cnn';
                    reqMethod.value = 'POST';
                    reqHeaders.value = JSON.stringify({
                        "Authorization": token ? `Bearer ${token}` : "Bearer YOUR_HF_TOKEN",
                        "Content-Type": "application/json"
                    }, null, 2);
                    reqBody.value = JSON.stringify({
                        "inputs": "The Eiffel Tower is a wrought-iron lattice tower on the Champ de Mars in Paris, France. It is named after the engineer Gustave Eiffel, whose company designed and built the tower. Constructed from 1887 to 1889 as the centerpiece of the 1889 World's Fair, it was initially criticized by some of France's leading artists and intellectuals for its design, but it has become a global cultural icon of France and one of the most recognizable structures in the world."
                    }, null, 2);
                    if (!token) alert("Note: No Hugging Face token found in Settings.");
                } else if (apiType === 'ollama') {
                    const endpoint = result.defaultEndpoint || 'http://localhost:11434/api/generate';
                    reqUrl.value = endpoint;
                    reqMethod.value = 'POST';
                    reqHeaders.value = JSON.stringify({ "Content-Type": "application/json" }, null, 2);
                    reqBody.value = JSON.stringify({
                        "model": "llama3",
                        "prompt": "Explain Quantum Entanglement simply.",
                        "stream": false
                    }, null, 2);
                } else if (apiType === 'groq') {
                    const key = result.groqKey || "";
                    reqUrl.value = 'https://api.groq.com/openai/v1/chat/completions';
                    reqMethod.value = 'POST';
                    reqHeaders.value = JSON.stringify({
                        "Authorization": `Bearer ${key || 'YOUR_GROQ_KEY'}`,
                        "Content-Type": "application/json"
                    }, null, 2);
                    reqBody.value = JSON.stringify({
                        "model": "llama3-8b-8192",
                        "messages": [{ "role": "user", "content": "Hello!" }]
                    }, null, 2);
                    if (!key) alert("Note: No Groq Key found in Settings.");
                } else if (apiType === 'deepseek') {
                    const key = result.deepseekKey || "";
                    reqUrl.value = 'https://api.deepseek.com/chat/completions';
                    reqMethod.value = 'POST';
                    reqHeaders.value = JSON.stringify({
                        "Authorization": `Bearer ${key || 'YOUR_DEEPSEEK_KEY'}`,
                        "Content-Type": "application/json"
                    }, null, 2);
                    reqBody.value = JSON.stringify({
                        "model": "deepseek-chat",
                        "messages": [{ "role": "user", "content": "Hello!" }]
                    }, null, 2);
                    if (!key) alert("Note: No DeepSeek Key found in Settings.");
                } else if (apiType === 'anthropic') {
                    const key = result.anthropicKey || "";
                    reqUrl.value = 'https://api.anthropic.com/v1/messages';
                    reqMethod.value = 'POST';
                    reqHeaders.value = JSON.stringify({
                        "x-api-key": key || 'YOUR_ANTHROPIC_KEY',
                        "anthropic-version": "2023-06-01",
                        "Content-Type": "application/json"
                    }, null, 2);
                    reqBody.value = JSON.stringify({
                        "model": "claude-3-opus-20240229",
                        "max_tokens": 1024,
                        "messages": [{ "role": "user", "content": "Hello!" }]
                    }, null, 2);
                    if (!key) alert("Note: No Anthropic Key found in Settings.");
                } else if (apiType === 'openrouter') {
                    const key = result.openrouterKey || "";
                    reqUrl.value = 'https://openrouter.ai/api/v1/chat/completions';
                    reqMethod.value = 'POST';
                    reqHeaders.value = JSON.stringify({
                        "Authorization": `Bearer ${key || 'YOUR_OPENROUTER_KEY'}`,
                        "Content-Type": "application/json"
                    }, null, 2);
                    reqBody.value = JSON.stringify({
                        "model": "openai/gpt-3.5-turbo",
                        "messages": [{ "role": "user", "content": "Hello!" }]
                    }, null, 2);
                    if (!key) alert("Note: No OpenRouter Key found in Settings.");
                } else if (apiType === 'together') {
                    const key = result.togetherKey || "";
                    reqUrl.value = 'https://api.together.xyz/v1/chat/completions';
                    reqMethod.value = 'POST';
                    reqHeaders.value = JSON.stringify({
                        "Authorization": `Bearer ${key || 'YOUR_TOGETHER_KEY'}`,
                        "Content-Type": "application/json"
                    }, null, 2);
                    reqBody.value = JSON.stringify({
                        "model": "mistralai/Mixtral-8x7B-Instruct-v0.1",
                        "messages": [{ "role": "user", "content": "Hello!" }]
                    }, null, 2);
                    if (!key) alert("Note: No Together AI Key found in Settings.");
                } else if (apiType === 'cohere') {
                    const key = result.cohereKey || "";
                    reqUrl.value = 'https://api.cohere.ai/v1/chat';
                    reqMethod.value = 'POST';
                    reqHeaders.value = JSON.stringify({
                        "Authorization": `Bearer ${key || 'YOUR_COHERE_KEY'}`,
                        "Content-Type": "application/json"
                    }, null, 2);
                    reqBody.value = JSON.stringify({
                        "message": "Hello!",
                        "model": "command-r-plus"
                    }, null, 2);
                    if (!key) alert("Note: No Cohere Key found in Settings.");
                } else if (apiType === 'lmstudio') {
                    reqUrl.value = 'http://localhost:1234/v1/chat/completions';
                    reqMethod.value = 'POST';
                    reqHeaders.value = JSON.stringify({ "Content-Type": "application/json" }, null, 2);
                    reqBody.value = JSON.stringify({
                        "model": "local-model",
                        "messages": [{ "role": "user", "content": "Hello!" }]
                    }, null, 2);
                } else if (apiType === 'jan') {
                    reqUrl.value = 'http://localhost:1337/v1/chat/completions';
                    reqMethod.value = 'POST';
                    reqHeaders.value = JSON.stringify({ "Content-Type": "application/json" }, null, 2);
                    reqBody.value = JSON.stringify({
                        "model": "local-model",
                        "messages": [{ "role": "user", "content": "Hello!" }]
                    }, null, 2);
                } else if (apiType === 'joke') {
                    reqUrl.value = 'https://icanhazdadjoke.com/';
                    reqMethod.value = 'GET';
                    reqHeaders.value = JSON.stringify({ "Accept": "application/json" }, null, 2);
                    reqBody.value = "{}";
                } else if (apiType === 'cat-fact') {
                    reqUrl.value = 'https://catfact.ninja/fact';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'quotes') {
                    reqUrl.value = 'https://zenquotes.io/api/random';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'dog-fact') {
                    reqUrl.value = 'https://dog-api.kinduff.com/api/facts';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'poke') {
                    reqUrl.value = 'https://pokeapi.co/api/v2/pokemon/pikachu';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'ghibli') {
                    reqUrl.value = 'https://ghibliapi.vercel.app/films';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'weather') {
                    reqUrl.value = 'https://api.open-meteo.com/v1/forecast?latitude=52.52&longitude=13.41&current_weather=true';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'weatherbit') {
                    reqUrl.value = 'https://api.weatherbit.io/v2.0/current?city=Raleigh,NC&key=YOUR_KEY';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'ip-lookup') {
                    reqUrl.value = 'https://api.ipify.org?format=json';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'countries') {
                    reqUrl.value = 'https://restcountries.com/v3.1/name/india';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'nasa') {
                    reqUrl.value = 'https://api.nasa.gov/planetary/apod?api_key=DEMO_KEY';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'elevenlabs') {
                    const key = result.elevenlabsKey || "";
                    reqUrl.value = 'https://api.elevenlabs.io/v1/text-to-speech/21m00Tcm4TlvDq8ikWAM';
                    reqMethod.value = 'POST';
                    reqHeaders.value = JSON.stringify({
                        "xi-api-key": key || 'YOUR_ELEVENLABS_KEY',
                        "Content-Type": "application/json"
                    }, null, 2);
                    reqBody.value = JSON.stringify({
                        "text": "Hello! I am a high-fidelity AI voice.",
                        "model_id": "eleven_monolingual_v1"
                    }, null, 2);
                    if (!key) alert("Note: No ElevenLabs Key found in Settings.");
                } else if (apiType === 'stability') {
                    const key = result.stabilityKey || "";
                    reqUrl.value = 'https://api.stability.ai/v2beta/stable-image/generate/core';
                    reqMethod.value = 'POST';
                    reqHeaders.value = JSON.stringify({
                        "Authorization": `Bearer ${key || 'YOUR_STABILITY_KEY'}`,
                        "Accept": "application/json"
                    }, null, 2);
                    reqBody.value = JSON.stringify({
                        "prompt": "A futuristic city in the style of cyberpunk",
                        "output_format": "webp"
                    }, null, 2);
                    if (!key) alert("Note: No Stability AI Key found in Settings.");
                } else if (apiType === 'tvmaze') {
                    reqUrl.value = 'https://api.tvmaze.com/search/shows?q=girls';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'world-time') {
                    reqUrl.value = 'http://worldtimeapi.org/api/timezone/Etc/UTC';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'nasa-weather') {
                    reqUrl.value = 'https://api.nasa.gov/insight_weather/?api_key=DEMO_KEY&feedtype=json&ver=1.0';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'iss-location') {
                    reqUrl.value = 'http://api.open-notify.org/iss-now.json';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'iss-pass') {
                    reqUrl.value = 'http://api.open-notify.org/iss-pass.json?lat=45.0&lon=-122.3';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'open-library') {
                    reqUrl.value = 'https://openlibrary.org/search.json?q=the+lord+of+the+rings';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'coingecko') {
                    reqUrl.value = 'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'judge0') {
                    reqUrl.value = 'https://ce.judge0.com/submissions?base64_encoded=false&wait=true';
                    reqMethod.value = 'POST';
                    reqHeaders.value = JSON.stringify({ "Content-Type": "application/json" }, null, 2);
                    reqBody.value = JSON.stringify({
                        "source_code": "#include <iostream>\nint main() { std::cout << \"Hello World\"; return 0; }",
                        "language_id": 54
                    }, null, 2);
                } else if (apiType === 'coindesk') {
                    reqUrl.value = 'https://api.coindesk.com/v1/bpi/currentprice.json';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'jikan') {
                    reqUrl.value = 'https://api.jikan.moe/v4/random/anime';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'animechan') {
                    reqUrl.value = 'https://animechan.io/api/v1/quotes/random';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'dictionary') {
                    reqUrl.value = 'https://api.dictionaryapi.dev/api/v2/entries/en/hello';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'wikipedia') {
                    reqUrl.value = 'https://en.wikipedia.org/api/rest_v1/page/summary/Main_Page';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'universities') {
                    reqUrl.value = 'http://universities.hipolabs.com/search?country=United+States';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'zippopotam') {
                    reqUrl.value = 'https://api.zippopotam.us/us/90210';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'json-holder') {
                    reqUrl.value = 'https://jsonplaceholder.typicode.com/posts/1';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'random-user') {
                    reqUrl.value = 'https://randomuser.me/api/';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'postman-echo') {
                    reqUrl.value = 'https://postman-echo.com/get';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'httpbin') {
                    reqUrl.value = 'https://httpbin.org/get';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'reqres') {
                    reqUrl.value = 'https://reqres.in/api/users?page=2';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'qr-gen') {
                    reqUrl.value = 'https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=Hello';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'memes') {
                    reqUrl.value = 'https://api.imgflip.com/get_memes';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'ip-geo') {
                    reqUrl.value = 'https://ipapi.co/json/';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'mars') {
                    reqUrl.value = 'https://api.nasa.gov/mars-photos/api/v1/rovers/curiosity/photos?sol=1000&api_key=DEMO_KEY';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'omdb') {
                    const key = result.omdbKey || "";
                    reqUrl.value = `https://www.omdbapi.com/?t=Inception&apikey=${key || 'YOUR_OMDB_KEY'}`;
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                    if (!key) alert("Note: No OMDb Key found in Settings.");
                } else if (apiType === 'openligadb') {
                    reqUrl.value = 'https://api.openligadb.de/getmatchdata/bl1/2023/1';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'mtg') {
                    reqUrl.value = 'https://api.magicthegathering.io/v1/cards?name=Black+Lotus';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'dog-image') {
                    reqUrl.value = 'https://dog.ceo/api/breeds/image/random';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'libre-translate') {
                    reqUrl.value = 'https://libretranslate.de/translate';
                    reqMethod.value = 'POST';
                    reqHeaders.value = JSON.stringify({ "Content-Type": "application/json" }, null, 2);
                    reqBody.value = JSON.stringify({
                        "q": "Hello world!",
                        "source": "en",
                        "target": "es",
                        "format": "text",
                        "api_key": ""
                    }, null, 2);
                } else if (apiType === 'github') {
                    reqUrl.value = 'https://api.github.com/repos/facebook/react';
                    reqMethod.value = 'GET';
                    reqHeaders.value = JSON.stringify({ "Accept": "application/vnd.github.v3+json" }, null, 2);
                    reqBody.value = "{}";
                } else if (apiType === 'arxiv') {
                    reqUrl.value = 'http://export.arxiv.org/api/query?search_query=all:electron';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'binance') {
                    reqUrl.value = 'https://api.binance.com/api/v3/ticker/price?symbol=BTCUSDT';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'faker') {
                    reqUrl.value = 'https://fakerapi.it/api/v1/persons?_quantity=1&_gender=male&_birthday_start=2005-01-01';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'spacex') {
                    reqUrl.value = 'https://api.spacexdata.com/v3/launches/latest';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'go-apod') {
                    reqUrl.value = 'https://go-apod.herokuapp.com/apod';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'dnd') {
                    reqUrl.value = 'https://www.dnd5eapi.co/api/monsters/aboleth';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'cocktail') {
                    reqUrl.value = 'https://www.thecocktaildb.com/api/json/v1/1/search.php?s=margarita';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'meal') {
                    reqUrl.value = 'https://www.themealdb.com/api/json/v1/1/random.php';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'chuck-norris') {
                    reqUrl.value = 'https://api.chucknorris.io/jokes/random';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'bored') {
                    reqUrl.value = 'https://www.boredapi.com/api/activity';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'xkcd') {
                    reqUrl.value = 'https://xkcd.com/info.0.json';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'hello-world') {
                    reqUrl.value = 'https://hellosalut.stefanbohacek.dev/?lang=en';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'evil-insult') {
                    reqUrl.value = 'https://evilinsult.com/generate_insult.php?lang=en&type=json';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'forismatic') {
                    reqUrl.value = 'https://api.forismatic.com/api/1.0/?method=getQuote&format=json&lang=en';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'advice-slip') {
                    reqUrl.value = 'https://api.adviceslip.com/advice';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'geek-jokes') {
                    reqUrl.value = 'https://geek-jokes.sameerkumar.website/api?format=json';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'quotable') {
                    reqUrl.value = 'https://api.quotable.io/random';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'met-art') {
                    reqUrl.value = 'https://collectionapi.metmuseum.org/public/collection/v1/objects/436535';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'earthquake') {
                    reqUrl.value = 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_hour.geojson';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'numbers') {
                    reqUrl.value = 'http://numbersapi.com/42?json';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'agify') {
                    reqUrl.value = 'https://api.agify.io/?name=michael';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'coqui') {
                    reqUrl.value = 'https://api.coqui.ai/v1/tts';
                    reqMethod.value = 'POST';
                    reqHeaders.value = JSON.stringify({ "Content-Type": "application/json" }, null, 2);
                    reqBody.value = JSON.stringify({ "text": "Testing open-source voice synthesis." }, null, 2);
                } else if (apiType === 'bark') {
                    reqUrl.value = 'https://api.suno.ai/v1/bark/generate';
                    reqMethod.value = 'POST';
                    reqHeaders.value = JSON.stringify({ "Content-Type": "application/json" }, null, 2);
                    reqBody.value = JSON.stringify({ "prompt": "Hello world!" }, null, 2);
                } else if (apiType === 'rvc') {
                    reqUrl.value = 'https://api.rvc.ai/v1/convert';
                    reqMethod.value = 'POST';
                    reqHeaders.value = JSON.stringify({ "Content-Type": "application/json" }, null, 2);
                    reqBody.value = JSON.stringify({ "f0_up_key": 0, "f0_method": "rmvpe" }, null, 2);
                } else if (apiType === 'spotify') {
                    reqUrl.value = 'https://api.spotify.com/v1/search?q=track:Humble&type=track';
                    reqMethod.value = 'GET';
                    reqHeaders.value = JSON.stringify({ "Authorization": "Bearer YOUR_TOKEN" }, null, 2);
                    reqBody.value = "{}";
                } else if (apiType === 'genius') {
                    const token = result.geniusKey || "";
                    reqUrl.value = 'https://api.genius.com/search?q=Kendrick+Lamar';
                    reqMethod.value = 'GET';
                    reqHeaders.value = JSON.stringify({ "Authorization": `Bearer ${token || 'YOUR_TOKEN'}` }, null, 2);
                    reqBody.value = "{}";
                } else if (apiType === 'lastfm') {
                    reqUrl.value = 'http://ws.audioscrobbler.com/2.0/?method=chart.gettoptracks&api_key=YOUR_API_KEY&format=json';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'discogs') {
                    reqUrl.value = 'https://api.discogs.com/database/search?q=Nirvana';
                    reqMethod.value = 'GET';
                    reqHeaders.value = JSON.stringify({ "User-Agent": "MyExtension/1.0" }, null, 2);
                    reqBody.value = "{}";
                } else if (apiType === 'audiodb') {
                    reqUrl.value = 'https://theaudiodb.com/api/v1/json/2/search.php?s=Coldplay';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'soundcloud') {
                    reqUrl.value = 'https://api.soundcloud.com/tracks?q=house&client_id=YOUR_CLIENT_ID';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'artsy') {
                    reqUrl.value = 'https://api.artsy.net/api/v1/artworks/516df82b66774ad9b9000010';
                    reqMethod.value = 'GET';
                    reqHeaders.value = JSON.stringify({ "X-Xapp-Token": "YOUR_TOKEN" }, null, 2);
                    reqBody.value = "{}";
                } else if (apiType === 'harvard-art') {
                    reqUrl.value = 'https://api.harvardartmuseums.org/object?apikey=YOUR_API_KEY';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'rijksmuseum') {
                    reqUrl.value = 'https://www.rijksmuseum.nl/api/en/collection?key=YOUR_API_KEY&format=json';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'dribbble') {
                    reqUrl.value = 'https://api.dribbble.com/v2/user/shots?access_token=YOUR_TOKEN';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'deviantart') {
                    reqUrl.value = 'https://www.deviantart.com/api/v1/oauth2/browse/hot';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'reddit') {
                    reqUrl.value = 'https://www.reddit.com/r/javascript/top.json?limit=5';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'discord') {
                    reqUrl.value = 'https://discord.com/api/webhooks/YOUR_ID/YOUR_TOKEN';
                    reqMethod.value = 'POST';
                    reqHeaders.value = JSON.stringify({ "Content-Type": "application/json" }, null, 2);
                    reqBody.value = JSON.stringify({ "content": "Hello from API Tester!" }, null, 2);
                } else if (apiType === 'telegram') {
                    reqUrl.value = 'https://api.telegram.org/botYOUR_TOKEN/getMe';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'mastodon') {
                    reqUrl.value = 'https://mastodon.social/api/v1/timelines/public?local=true';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'bluesky') {
                    reqUrl.value = 'https://bsky.social/xrpc/app.bsky.feed.getTimeline';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'flightaware') {
                    reqUrl.value = 'https://aeroapi.flightaware.com/aeroapi/flights/ident/AFR001';
                    reqMethod.value = 'GET';
                    reqHeaders.value = JSON.stringify({ "x-apikey": "YOUR_KEY" }, null, 2);
                    reqBody.value = "{}";
                } else if (apiType === 'marinetraffic') {
                    reqUrl.value = 'https://services.marinetraffic.com/api/exportvessels/v:8/YOUR_API_KEY/timespan:10';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'tfl') {
                    reqUrl.value = 'https://api.tfl.gov.uk/Line/victoria/Status';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'spacex-rockets') {
                    reqUrl.value = 'https://api.spacexdata.com/v4/rockets';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'world-bank') {
                    reqUrl.value = 'https://api.worldbank.org/v2/country/all/indicator/SP.POP.TOTL?format=json';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'un-data') {
                    reqUrl.value = 'https://data.un.org/ws/rest/data/UNESCO,DF_UNSD_CULTURAL_HERITAGE,1.0/...';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'datagov') {
                    reqUrl.value = 'https://catalog.data.gov/api/3/action/package_list';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'eurostat') {
                    reqUrl.value = 'https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_manr?format=JSON&lang=en';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'random-web') {
                    reqUrl.value = 'https://random-data-api.com/api/v2/beers';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'public-apis') {
                    reqUrl.value = 'https://api.apis.guru/v2/list.json';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'osm') {
                    reqUrl.value = 'https://nominatim.openstreetmap.org/search?q=Berlin&format=json';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'pubmed') {
                    reqUrl.value = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&term=cancer&retmode=json';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'noaa') {
                    reqUrl.value = 'https://www.ncdc.noaa.gov/cdo-web/api/v2/datasets';
                    reqMethod.value = 'GET';
                    reqHeaders.value = JSON.stringify({ "token": "YOUR_TOKEN" }, null, 2);
                    reqBody.value = "{}";
                } else if (apiType === 'airvisual') {
                    reqUrl.value = 'http://api.airvisual.com/v2/nearest_city?key=YOUR_API_KEY';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'openaq') {
                    reqUrl.value = 'https://api.openaq.org/v2/latest';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'exoplanet') {
                    reqUrl.value = 'https://exoplanetarchive.ipac.caltech.edu/cgi-bin/nstedAPI/nph-nstedAPI?table=cumulative&format=json';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'disease-sh') {
                    reqUrl.value = 'https://disease.sh/v3/covid-19/all';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'acnh') {
                    reqUrl.value = 'https://acnhapi.com/v1/fish/1';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'ocean-drivers') {
                    reqUrl.value = 'https://api.oceandrivers.com/v1.0/getAirTemp/stationName';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'open-food') {
                    reqUrl.value = 'https://world.openfoodfacts.org/api/v0/product/737628064502.json';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'brewery') {
                    reqUrl.value = 'https://api.openbrewerydb.org/breweries/random';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'coffee') {
                    reqUrl.value = 'https://api.sampleapis.com/coffee/hot';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'tmdb') {
                    const key = result.tmdbKey || "";
                    reqUrl.value = `https://api.themoviedb.org/3/movie/popular?api_key=${key || 'YOUR_KEY'}`;
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                    if (!key) alert("Note: No TMDb Key found in Settings.");
                } else if (apiType === 'anilist') {
                    reqUrl.value = 'https://graphql.anilist.co';
                    reqMethod.value = 'POST';
                    reqHeaders.value = JSON.stringify({ "Content-Type": "application/json" }, null, 2);
                    reqBody.value = JSON.stringify({ "query": "{ Page { media(sort: POPULARITY_DESC) { title { english } } } }" }, null, 2);
                } else if (apiType === 'google-books') {
                    reqUrl.value = 'https://www.googleapis.com/books/v1/volumes?q=harry+potter';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'nytimes-books') {
                    reqUrl.value = 'https://api.nytimes.com/svc/books/v3/lists/current/hardcover-fiction.json?api-key=YOUR_KEY';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'gutendex') {
                    reqUrl.value = 'https://gutendex.com/books/?ids=1,2,3';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'chess') {
                    reqUrl.value = 'https://api.chess.com/pub/player/erik';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'bgg') {
                    reqUrl.value = 'https://boardgamegeek.com/xmlapi2/thing?id=174430';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'rawg') {
                    reqUrl.value = 'https://api.rawg.io/api/games?key=YOUR_KEY&search=cyberpunk';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'steam') {
                    reqUrl.value = 'https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=440&count=3';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'twitch') {
                    reqUrl.value = 'https://api.twitch.tv/helix/streams?user_login=monstercat';
                    reqMethod.value = 'GET';
                    reqHeaders.value = JSON.stringify({ "Client-ID": "YOUR_CLIENT_ID", "Authorization": "Bearer YOUR_TOKEN" }, null, 2);
                    reqBody.value = "{}";
                } else if (apiType === 'genderize') {
                    reqUrl.value = 'https://api.genderize.io/?name=luc';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'nationalize') {
                    reqUrl.value = 'https://api.nationalize.io/?name=nathaniel';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'replicate') {
                    reqUrl.value = 'https://api.replicate.com/v1/predictions';
                    reqMethod.value = 'POST';
                    reqHeaders.value = JSON.stringify({ "Authorization": "Token YOUR_TOKEN", "Content-Type": "application/json" }, null, 2);
                    reqBody.value = JSON.stringify({ "version": "...", "input": { "prompt": "a professional portrait" } }, null, 2);
                } else if (apiType === 'palm') {
                    reqUrl.value = 'https://generativelanguage.googleapis.com/v1beta3/models/text-bison-001:generateText?key=YOUR_KEY';
                    reqMethod.value = 'POST';
                    reqHeaders.value = JSON.stringify({ "Content-Type": "application/json" }, null, 2);
                    reqBody.value = JSON.stringify({ "prompt": { "text": "Write a poem about snow." } }, null, 2);
                } else if (apiType === 'hf-inference') {
                    const token = result.hfToken || "";
                    reqUrl.value = 'https://api-inference.huggingface.co/models/gpt2';
                    reqMethod.value = 'POST';
                    reqHeaders.value = JSON.stringify({ "Authorization": `Bearer ${token || 'YOUR_TOKEN'}` }, null, 2);
                    reqBody.value = JSON.stringify({ "inputs": "The weather today is" }, null, 2);
                } else if (apiType === 'fortnite') {
                    reqUrl.value = 'https://fortniteapi.io/v2/shop?lang=en';
                    reqMethod.value = 'GET';
                    reqHeaders.value = JSON.stringify({ "Authorization": "YOUR_KEY" }, null, 2);
                    reqBody.value = "{}";
                } else if (apiType === 'valorant') {
                    reqUrl.value = 'https://api.henrikdev.xyz/valorant/v1/content';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'minecraft') {
                    reqUrl.value = 'https://api.mojang.com/users/profiles/minecraft/Steve';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'league') {
                    reqUrl.value = 'https://na1.api.riotgames.com/lol/summoner/v4/summoners/by-name/Doublelift?api_key=YOUR_KEY';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'overwatch') {
                    reqUrl.value = 'https://overfast-api.tekrop.fr/players/Player-1234';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'newsapi') {
                    const key = result.newsapiKey || "";
                    reqUrl.value = `https://newsapi.org/v2/top-headlines?country=us&apiKey=${key || 'YOUR_KEY'}`;
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'gnews') {
                    reqUrl.value = 'https://gnews.io/api/v4/search?q=example&token=YOUR_API_KEY';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'mediastack') {
                    reqUrl.value = 'http://api.mediastack.com/v1/news?access_key=YOUR_KEY';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'currents') {
                    reqUrl.value = 'https://api.currentsapi.services/v1/latest-news?apiKey=YOUR_KEY';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'bing-news') {
                    reqUrl.value = 'https://api.bing.microsoft.com/v7.0/news/search?q=technology';
                    reqMethod.value = 'GET';
                    reqHeaders.value = JSON.stringify({ "Ocp-Apim-Subscription-Key": "YOUR_KEY" }, null, 2);
                    reqBody.value = "{}";
                } else if (apiType === 'newsdata') {
                    reqUrl.value = 'https://newsdata.io/api/1/news?apikey=YOUR_KEY&q=pizza';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'youtube') {
                    reqUrl.value = 'https://www.googleapis.com/youtube/v3/videos?part=snippet&chart=mostPopular&key=YOUR_KEY';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'vimeo') {
                    reqUrl.value = 'https://api.vimeo.com/videos/123456';
                    reqMethod.value = 'GET';
                    reqHeaders.value = JSON.stringify({ "Authorization": "Bearer YOUR_TOKEN" }, null, 2);
                    reqBody.value = "{}";
                } else if (apiType === 'pexels') {
                    const key = result.pexelsKey || "";
                    reqUrl.value = 'https://api.pexels.com/v1/search?query=nature';
                    reqMethod.value = 'GET';
                    reqHeaders.value = JSON.stringify({ "Authorization": key || "YOUR_KEY" }, null, 2);
                    reqBody.value = "{}";
                } else if (apiType === 'pixabay') {
                    reqUrl.value = 'https://pixabay.com/api/?key=YOUR_KEY&q=yellow+flowers';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'unsplash') {
                    const key = result.unsplashKey || "";
                    reqUrl.value = 'https://api.unsplash.com/photos/random';
                    reqMethod.value = 'GET';
                    reqHeaders.value = JSON.stringify({ "Authorization": `Client-ID ${key || "YOUR_KEY"}` }, null, 2);
                    reqBody.value = "{}";
                } else if (apiType === 'comic-vine') {
                    reqUrl.value = 'https://comicvine.gamespot.com/api/characters/?api_key=YOUR_KEY&format=json';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'superhero') {
                    reqUrl.value = 'https://superheroapi.com/api/YOUR_KEY/245';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'shazam') {
                    reqUrl.value = 'https://shazam.p.rapidapi.com/charts/track';
                    reqMethod.value = 'GET';
                    reqHeaders.value = JSON.stringify({ "X-RapidAPI-Key": "YOUR_KEY", "X-RapidAPI-Host": "shazam.p.rapidapi.com" }, null, 2);
                    reqBody.value = "{}";
                } else if (apiType === 'deezer') {
                    reqUrl.value = 'https://api.deezer.com/search?q=artist:"alina baraz"';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'audd') {
                    reqUrl.value = 'https://api.audd.io/?api_token=test&url=...';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'musixmatch') {
                    reqUrl.value = 'https://api.musixmatch.com/ws/1.1/track.search?q_artist=kendrick&apikey=YOUR_KEY';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'amadeus') {
                    reqUrl.value = 'https://test.api.amadeus.com/v1/shopping/flight-destinations?origin=PAR';
                    reqMethod.value = 'GET';
                    reqHeaders.value = JSON.stringify({ "Authorization": "Bearer YOUR_TOKEN" }, null, 2);
                    reqBody.value = "{}";
                } else if (apiType === 'skyscanner') {
                    reqUrl.value = 'https://skyscanner-api.p.rapidapi.com/v3/flights/live/search/...';
                    reqMethod.value = 'GET';
                    reqHeaders.value = JSON.stringify({ "X-RapidAPI-Key": "YOUR_KEY" }, null, 2);
                    reqBody.value = "{}";
                } else if (apiType === 'booking') {
                    reqUrl.value = 'https://distribution-xml.booking.com/json/getHotelDescriptionPhotos?hotel_id=10004';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'tripadvisor') {
                    reqUrl.value = 'https://api.content.tripadvisor.com/api/v1/location/nearby_search?latLong=48.8566%2C2.3522';
                    reqMethod.value = 'GET';
                    reqHeaders.value = JSON.stringify({ "X-TripAdvisor-Key": "YOUR_KEY" }, null, 2);
                    reqBody.value = "{}";
                } else if (apiType === 'kiwi') {
                    reqUrl.value = 'https://api.tequila.kiwi.com/v2/search?fly_from=PRG&fly_to=LON&date_from=01/01/2024';
                    reqMethod.value = 'GET';
                    reqHeaders.value = JSON.stringify({ "apikey": "YOUR_KEY" }, null, 2);
                    reqBody.value = "{}";
                } else if (apiType === 'mapbox') {
                    reqUrl.value = 'https://api.mapbox.com/geocoding/v5/mapbox.places/Los%20Angeles.json?access_token=YOUR_TOKEN';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'tomtom') {
                    reqUrl.value = 'https://api.tomtom.com/search/2/geocode/Amsterdam.json?key=YOUR_KEY';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'here') {
                    reqUrl.value = 'https://geocode.search.hereapi.com/v1/geocode?q=Invalidenstr+117%2C+Berlin&apiKey=YOUR_KEY';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'foursquare') {
                    reqUrl.value = 'https://api.foursquare.com/v3/places/search?query=coffee';
                    reqMethod.value = 'GET';
                    reqHeaders.value = JSON.stringify({ "Authorization": "YOUR_KEY" }, null, 2);
                    reqBody.value = "{}";
                } else if (apiType === 'geoapify') {
                    reqUrl.value = 'https://api.geoapify.com/v1/geocode/search?text=Berlin&apiKey=YOUR_KEY';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'strava') {
                    reqUrl.value = 'https://www.strava.com/api/v3/athlete';
                    reqMethod.value = 'GET';
                    reqHeaders.value = JSON.stringify({ "Authorization": "Bearer YOUR_TOKEN" }, null, 2);
                    reqBody.value = "{}";
                } else if (apiType === 'fitbit') {
                    reqUrl.value = 'https://api.fitbit.com/1/user/-/profile.json';
                    reqMethod.value = 'GET';
                    reqHeaders.value = JSON.stringify({ "Authorization": "Bearer YOUR_TOKEN" }, null, 2);
                    reqBody.value = "{}";
                } else if (apiType === 'nutritionix') {
                    reqUrl.value = 'https://trackapi.nutritionix.com/v2/search/instant?query=apple';
                    reqMethod.value = 'GET';
                    reqHeaders.value = JSON.stringify({ "x-app-id": "YOUR_ID", "x-app-key": "YOUR_KEY" }, null, 2);
                    reqBody.value = "{}";
                } else if (apiType === 'fda') {
                    reqUrl.value = 'https://api.fda.gov/food/enforcement.json?limit=1';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'who') {
                    reqUrl.value = 'https://ghoapi.azureedge.net/api/Indicator';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'sportsdata') {
                    reqUrl.value = 'https://api.sportsdata.io/v3/nfl/scores/json/News?key=YOUR_KEY';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'football') {
                    reqUrl.value = 'https://v3.football.api-sports.io/leagues';
                    reqMethod.value = 'GET';
                    reqHeaders.value = JSON.stringify({ "x-rapidapi-key": "YOUR_KEY" }, null, 2);
                    reqBody.value = "{}";
                } else if (apiType === 'nba') {
                    reqUrl.value = 'https://api-nba-v1.p.rapidapi.com/teams';
                    reqMethod.value = 'GET';
                    reqHeaders.value = JSON.stringify({ "x-rapidapi-key": "YOUR_KEY" }, null, 2);
                    reqBody.value = "{}";
                } else if (apiType === 'nhl') {
                    reqUrl.value = 'https://api-web.nhle.com/v1/standings/now';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'espn') {
                    reqUrl.value = 'https://site.api.espn.com/apis/site/v2/sports/football/college-football/news';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'virustotal') {
                    reqUrl.value = 'https://www.virustotal.com/api/v3/files/{id}';
                    reqMethod.value = 'GET';
                    reqHeaders.value = JSON.stringify({ "x-apikey": "YOUR_KEY" }, null, 2);
                    reqBody.value = "{}";
                } else if (apiType === 'abuseipdb') {
                    reqUrl.value = 'https://api.abuseipdb.com/api/v2/check?ipAddress=1.1.1.1';
                    reqMethod.value = 'GET';
                    reqHeaders.value = JSON.stringify({ "Key": "YOUR_KEY", "Accept": "application/json" }, null, 2);
                    reqBody.value = "{}";
                } else if (apiType === 'shodan') {
                    reqUrl.value = 'https://api.shodan.io/shodan/host/8.8.8.8?key=YOUR_KEY';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'pwned') {
                    reqUrl.value = 'https://haveibeenpwned.com/api/v3/breachedaccount/test@example.com';
                    reqMethod.value = 'GET';
                    reqHeaders.value = JSON.stringify({ "hibp-api-key": "YOUR_KEY" }, null, 2);
                    reqBody.value = "{}";
                } else if (apiType === 'ipquality') {
                    reqUrl.value = 'https://www.ipqualityscore.com/api/json/ip/YOUR_KEY/8.8.8.8';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'yahoofinance') {
                    reqUrl.value = 'https://yfapi.net/v6/finance/quote?symbols=AAPL,BTC-USD';
                    reqMethod.value = 'GET';
                    reqHeaders.value = JSON.stringify({ "x-api-key": "YOUR_KEY" }, null, 2);
                    reqBody.value = "{}";
                } else if (apiType === 'finnhub') {
                    reqUrl.value = 'https://finnhub.io/api/v1/quote?symbol=AAPL&token=YOUR_TOKEN';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'twelvedata') {
                    reqUrl.value = 'https://api.twelvedata.com/quote?symbol=AAPL&apikey=YOUR_KEY';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'marketstack') {
                    reqUrl.value = 'http://api.marketstack.com/v1/eod?access_key=YOUR_KEY&symbols=AAPL';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'iexcloud') {
                    reqUrl.value = 'https://cloud.iexapis.com/v1/stock/aapl/quote?token=YOUR_TOKEN';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'coinmarketcap') {
                    reqUrl.value = 'https://pro-api.coinmarketcap.com/v1/cryptocurrency/listings/latest';
                    reqMethod.value = 'GET';
                    reqHeaders.value = JSON.stringify({ "X-CMC_PRO_API_KEY": "YOUR_KEY" }, null, 2);
                    reqBody.value = "{}";
                } else if (apiType === 'cryptocompare') {
                    reqUrl.value = 'https://min-api.cryptocompare.com/data/price?fsym=BTC&tsyms=USD,JPY,EUR';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'coincap') {
                    reqUrl.value = 'https://api.coincap.io/v2/assets';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'nomics') {
                    reqUrl.value = 'https://api.nomics.com/v1/currencies/ticker?key=YOUR_KEY&ids=BTC,ETH,XRP';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'messari') {
                    reqUrl.value = 'https://data.messari.io/api/v1/assets/bitcoin/metrics';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'shopify') {
                    reqUrl.value = 'https://{store}.myshopify.com/admin/api/2023-01/products.json';
                    reqMethod.value = 'GET';
                    reqHeaders.value = JSON.stringify({ "X-Shopify-Access-Token": "YOUR_TOKEN" }, null, 2);
                    reqBody.value = "{}";
                } else if (apiType === 'woocommerce') {
                    reqUrl.value = 'https://example.com/wp-json/wc/v3/products';
                    reqMethod.value = 'GET';
                    reqHeaders.value = JSON.stringify({ "Authorization": "Basic YOUR_BASE64_AUTH" }, null, 2);
                    reqBody.value = "{}";
                } else if (apiType === 'amazon-pa') {
                    reqUrl.value = 'https://webservices.amazon.com/paapi5/searchitems';
                    reqMethod.value = 'POST';
                    reqHeaders.value = JSON.stringify({ "Content-Type": "application/json", "X-Amz-Target": "com.amazon.paapi5.v1.ProductAdvertisingAPIv1.SearchItems" }, null, 2);
                    reqBody.value = JSON.stringify({ "Keywords": "Harry Potter", "PartnerTag": "your-tag-20", "PartnerType": "Associates" }, null, 2);
                } else if (apiType === 'etsy') {
                    reqUrl.value = 'https://openapi.etsy.com/v3/application/shops/{shop_id}';
                    reqMethod.value = 'GET';
                    reqHeaders.value = JSON.stringify({ "x-api-key": "YOUR_KEY" }, null, 2);
                    reqBody.value = "{}";
                } else if (apiType === 'ebay') {
                    reqUrl.value = 'https://api.ebay.com/buy/browse/v1/item_summary/search?q=drone';
                    reqMethod.value = 'GET';
                    reqHeaders.value = JSON.stringify({ "Authorization": "Bearer YOUR_TOKEN" }, null, 2);
                    reqBody.value = "{}";
                } else if (apiType === 'deepl') {
                    reqUrl.value = 'https://api-free.deepl.com/v2/translate';
                    reqMethod.value = 'POST';
                    reqHeaders.value = JSON.stringify({ "Authorization": "DeepL-Auth-Key YOUR_KEY", "Content-Type": "application/json" }, null, 2);
                    reqBody.value = JSON.stringify({ "text": ["Hello world"], "target_lang": "DE" }, null, 2);
                } else if (apiType === 'azure-translate') {
                    reqUrl.value = 'https://api.cognitive.microsofttranslator.com/translate?api-version=3.0&to=zh-Hans';
                    reqMethod.value = 'POST';
                    reqHeaders.value = JSON.stringify({ "Ocp-Apim-Subscription-Key": "YOUR_KEY", "Content-Type": "application/json" }, null, 2);
                    reqBody.value = JSON.stringify([{ "Text": "I would really like to eat some pork buns." }], null, 2);
                } else if (apiType === 'watson') {
                    reqUrl.value = 'https://api.eu-gb.language-translator.watson.cloud.ibm.com/instances/ID/v3/translate?version=2018-05-01';
                    reqMethod.value = 'POST';
                    reqHeaders.value = JSON.stringify({ "Authorization": "Basic YOUR_KEY", "Content-Type": "application/json" }, null, 2);
                    reqBody.value = JSON.stringify({ "text": ["Hello"], "model_id": "en-es" }, null, 2);
                } else if (apiType === 'lingvanex') {
                    reqUrl.value = 'https://api-b2b.backenster.com/b1/api/v3/translate';
                    reqMethod.value = 'POST';
                    reqHeaders.value = JSON.stringify({ "Authorization": "Bearer YOUR_TOKEN", "Content-Type": "application/json" }, null, 2);
                    reqBody.value = JSON.stringify({ "from": "en_GB", "to": "de_DE", "data": "Hello World" }, null, 2);
                } else if (apiType === 'mymemory') {
                    reqUrl.value = 'https://api.mymemory.translated.net/get?q=Hello World!&langpair=en|it';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'pdfco') {
                    reqUrl.value = 'https://api.pdf.co/v1/pdf/convert/from/url';
                    reqMethod.value = 'POST';
                    reqHeaders.value = JSON.stringify({ "x-api-key": "YOUR_KEY", "Content-Type": "application/json" }, null, 2);
                    reqBody.value = JSON.stringify({ "url": "https://example.com", "name": "result.pdf" }, null, 2);
                } else if (apiType === 'ilovepdf') {
                    reqUrl.value = 'https://api.ilovepdf.com/v1/auth';
                    reqMethod.value = 'POST';
                    reqHeaders.value = JSON.stringify({ "Content-Type": "application/json" }, null, 2);
                    reqBody.value = JSON.stringify({ "public_key": "YOUR_KEY" }, null, 2);
                } else if (apiType === 'docparser') {
                    reqUrl.value = 'https://api.docparser.com/v1/results/{parser_id}?api_key=YOUR_KEY';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'comet') {
                    reqUrl.value = 'https://www.comet.com/api/rest/v2/experiments';
                    reqMethod.value = 'GET';
                    reqHeaders.value = JSON.stringify({ "Authorization": "YOUR_KEY" }, null, 2);
                    reqBody.value = "{}";
                } else if (apiType === 'pdfshift') {
                    reqUrl.value = 'https://api.pdfshift.io/v3/convert/pdf';
                    reqMethod.value = 'POST';
                    reqHeaders.value = JSON.stringify({ "Authorization": "Basic YOUR_KEY", "Content-Type": "application/json" }, null, 2);
                    reqBody.value = JSON.stringify({ "source": "https://www.google.com" }, null, 2);
                } else if (apiType === 'adafruit') {
                    reqUrl.value = 'https://io.adafruit.com/api/v2/{username}/feeds';
                    reqMethod.value = 'GET';
                    reqHeaders.value = JSON.stringify({ "X-AIO-Key": "YOUR_KEY" }, null, 2);
                    reqBody.value = "{}";
                } else if (apiType === 'particle') {
                    reqUrl.value = 'https://api.particle.io/v1/devices?access_token=YOUR_TOKEN';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'thingspeak') {
                    reqUrl.value = 'https://api.thingspeak.com/channels/9/feeds.json?api_key=YOUR_KEY';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'blynk') {
                    reqUrl.value = 'https://blynk.cloud/external/api/get?token=YOUR_TOKEN&v1';
                    reqMethod.value = 'GET';
                    reqHeaders.value = "{}";
                    reqBody.value = "{}";
                } else if (apiType === 'losant') {
                    reqUrl.value = 'https://api.losant.com/applications/{appId}/devices';
                    reqMethod.value = 'GET';
                    reqHeaders.value = JSON.stringify({ "Authorization": "Bearer YOUR_TOKEN" }, null, 2);
                    reqBody.value = "{}";
                }
            });
        });
    });

    // AI Parameters Toggle
    const toggleAiBtn = document.getElementById('toggle-ai-params');
    const aiParamsPanel = document.getElementById('ai-params');
    toggleAiBtn.addEventListener('click', () => {
        const isHidden = aiParamsPanel.style.display === 'none';
        aiParamsPanel.style.display = isHidden ? 'block' : 'none';
    });

    // AI Playground Filters & Grouping
    const filterBtns = document.querySelectorAll('.filter-btn');
    const aiList = document.getElementById('ai-list');
    const allCards = Array.from(document.querySelectorAll('.ai-card'));

    const updatePlayground = (filter) => {
        // Clear existing content
        aiList.innerHTML = '';

        // Filter cards by category
        const filteredCards = allCards.filter(card => {
            const type = card.getAttribute('data-type');
            return filter === 'all' || type === filter;
        });

        // Split into Free and Key Required based on data-free attribute
        const freeCards = filteredCards.filter(card => card.getAttribute('data-free') === 'true');
        const keyCards = filteredCards.filter(card => card.getAttribute('data-free') === 'false');

        // Render Free Section
        if (freeCards.length > 0) {
            const freeSection = document.createElement('div');
            freeSection.className = 'playground-section';
            freeSection.innerHTML = '<div class="playground-section-header">No Key Required</div>';

            const freeGrid = document.createElement('div');
            freeGrid.className = 'cards-grid';
            freeCards.forEach(card => freeGrid.appendChild(card));

            freeSection.appendChild(freeGrid);
            aiList.appendChild(freeSection);
        }

        // Render Separator (if both sections exist)
        if (freeCards.length > 0 && keyCards.length > 0) {
            const sep = document.createElement('div');
            sep.className = 'playground-separator';
            aiList.appendChild(sep);
        }

        // Render Key Required Section
        if (keyCards.length > 0) {
            const keySection = document.createElement('div');
            keySection.className = 'playground-section';
            keySection.innerHTML = '<div class="playground-section-header">Key Required</div>';

            const keyGrid = document.createElement('div');
            keyGrid.className = 'cards-grid';
            keyCards.forEach(card => keyGrid.appendChild(card));

            keySection.appendChild(keyGrid);
            aiList.appendChild(keySection);
        }
    };

    filterBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const filter = btn.getAttribute('data-filter');
            filterBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            updatePlayground(filter);
        });
    });

    // Initial render
    updatePlayground('all');

    // Token counter (Simplified: ~4 chars per token)
    const tokenCounter = document.getElementById('token-counter');
    if (reqBody && tokenCounter) {
        reqBody.addEventListener('input', () => {
            const text = reqBody.value;
            const estTokens = Math.ceil(text.length / 4);
            tokenCounter.textContent = `Est. Tokens: ${estTokens}`;
        });
    }

    // Settings Logic
    const saveSettingsBtn = document.getElementById('save-settings');
    const hfTokenInput = document.getElementById('hf-token');
    const geminiKeyInput = document.getElementById('gemini-key');
    const openaiKeyInput = document.getElementById('openai-key');
    const groqKeyInput = document.getElementById('groq-key');
    const deepseekKeyInput = document.getElementById('deepseek-key');
    const anthropicKeyInput = document.getElementById('anthropic-key');
    const openrouterKeyInput = document.getElementById('openrouter-key');
    const togetherKeyInput = document.getElementById('together-key');
    const cohereKeyInput = document.getElementById('cohere-key');
    const elevenlabsKeyInput = document.getElementById('elevenlabs-key');
    const stabilityKeyInput = document.getElementById('stability-key');
    const omdbKeyInput = document.getElementById('omdb-key');
    const tmdbKeyInput = document.getElementById('tmdb-key');
    const geniusKeyInput = document.getElementById('genius-key');
    const spotifyKeyInput = document.getElementById('spotify-key');
    const newsapiKeyInput = document.getElementById('newsapi-key');
    const pexelsKeyInput = document.getElementById('pexels-key');
    const unsplashKeyInput = document.getElementById('unsplash-key');
    const defaultEndpointInput = document.getElementById('default-endpoint');

    saveSettingsBtn.addEventListener('click', () => {
        chrome.storage.local.set({
            hfToken: hfTokenInput.value,
            geminiKey: geminiKeyInput.value,
            openaiKey: openaiKeyInput.value,
            groqKey: groqKeyInput.value,
            deepseekKey: deepseekKeyInput.value,
            anthropicKey: anthropicKeyInput.value,
            openrouterKey: openrouterKeyInput.value,
            togetherKey: togetherKeyInput.value,
            cohereKey: cohereKeyInput.value,
            elevenlabsKey: elevenlabsKeyInput.value,
            stabilityKey: stabilityKeyInput.value,
            omdbKey: omdbKeyInput.value,
            tmdbKey: tmdbKeyInput.value,
            geniusKey: geniusKeyInput.value,
            spotifyKey: spotifyKeyInput.value,
            newsapiKey: newsapiKeyInput.value,
            pexelsKey: pexelsKeyInput.value,
            unsplashKey: unsplashKeyInput.value,
            defaultEndpoint: defaultEndpointInput.value
        }, () => {
            alert('Settings saved!');
        });
    });

    // Load Initial Data
    chrome.storage.local.get([
        'hfToken', 'geminiKey', 'openaiKey', 'groqKey', 'deepseekKey',
        'anthropicKey', 'openrouterKey', 'togetherKey', 'cohereKey',
        'elevenlabsKey', 'stabilityKey', 'omdbKey', 'tmdbKey',
        'geniusKey', 'spotifyKey', 'newsapiKey', 'pexelsKey', 'unsplashKey',
        'defaultEndpoint'
    ], (result) => {
        if (result.hfToken) hfTokenInput.value = result.hfToken;
        if (result.geminiKey) geminiKeyInput.value = result.geminiKey;
        if (result.openaiKey) openaiKeyInput.value = result.openaiKey;
        if (result.groqKey) groqKeyInput.value = result.groqKey;
        if (result.deepseekKey) deepseekKeyInput.value = result.deepseekKey;
        if (result.anthropicKey) anthropicKeyInput.value = result.anthropicKey;
        if (result.openrouterKey) openrouterKeyInput.value = result.openrouterKey;
        if (result.togetherKey) togetherKeyInput.value = result.togetherKey;
        if (result.cohereKey) cohereKeyInput.value = result.cohereKey;
        if (result.elevenlabsKey) elevenlabsKeyInput.value = result.elevenlabsKey;
        if (result.stabilityKey) stabilityKeyInput.value = result.stabilityKey;
        if (result.omdbKey) omdbKeyInput.value = result.omdbKey;
        if (result.tmdbKey) tmdbKeyInput.value = result.tmdbKey;
        if (result.geniusKey) geniusKeyInput.value = result.geniusKey;
        if (result.spotifyKey) spotifyKeyInput.value = result.spotifyKey;
        if (result.newsapiKey) newsapiKeyInput.value = result.newsapiKey;
        if (result.pexelsKey) pexelsKeyInput.value = result.pexelsKey;
        if (result.unsplashKey) unsplashKeyInput.value = result.unsplashKey;
        if (result.defaultEndpoint) defaultEndpointInput.value = result.defaultEndpoint;
    });

    renderHistory();
});
