(function() {
    // Встроенный worker для gif.js (чтобы избежать MIME-ошибок)
    const workerScript = `importScripts('https://cdn.jsdelivr.net/npm/gif.js@0.2.0/dist/gif.worker.js');`;
    const blob = new Blob([workerScript], { type: 'application/javascript' });
    const workerUrl = URL.createObjectURL(blob);

    // Элементы DOM
    const coverImage = document.getElementById('coverImage');
    const imageInput = document.getElementById('imageInput');
    const overlayInput = document.getElementById('overlayInput');
    const enableOverlay = document.getElementById('enableOverlay');
    const hideCenterLabel = document.getElementById('hideCenterLabel');
    const opacitySlider = document.getElementById('opacity');
    const opacityValue = document.getElementById('opacityValue');
    const scaleSlider = document.getElementById('scale');
    const scaleValue = document.getElementById('scaleValue');
    const fitModeSelect = document.getElementById('fitMode');
    const frameCountSlider = document.getElementById('frameCount');
    const frameCountValue = document.getElementById('frameCountValue');
    const fpsSlider = document.getElementById('fps');
    const fpsValue = document.getElementById('fpsValue');
    const durationInfo = document.getElementById('durationInfo');
    const createGifBtn = document.getElementById('createGifBtn');
    const progress = document.getElementById('progress');
    const progressFill = document.getElementById('progressFill');
    const status = document.getElementById('status');
    const downloadContainer = document.getElementById('downloadContainer');
    const downloadLink = document.getElementById('downloadLink');

    // Переменная для загруженной этикетки
    let overlayImage = null;

    // Обновление значений слайдеров
    function updateValues() {
        frameCountValue.textContent = frameCountSlider.value;
        fpsValue.textContent = fpsSlider.value;
        const duration = (frameCountSlider.value / fpsSlider.value).toFixed(1);
        durationInfo.innerHTML = `⏱️ Длительность: ${duration}s`;
    }
    frameCountSlider.addEventListener('input', updateValues);
    fpsSlider.addEventListener('input', updateValues);
    updateValues();

    opacitySlider.addEventListener('input', () => {
        opacityValue.textContent = parseFloat(opacitySlider.value).toFixed(2);
    });
    scaleSlider.addEventListener('input', () => {
        scaleValue.textContent = parseFloat(scaleSlider.value).toFixed(2);
    });

    // Загрузка основного изображения
    imageInput.addEventListener('change', function(e) {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = function(event) {
                coverImage.src = event.target.result;
            };
            reader.readAsDataURL(file);
        }
    });

    // Загрузка изображения этикетки
    overlayInput.addEventListener('change', function(e) {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = function(event) {
                const img = new Image();
                img.onload = () => {
                    overlayImage = img;
                };
                img.src = event.target.result;
            };
            reader.readAsDataURL(file);
        } else {
            overlayImage = null;
        }
    });

    // Функция рисования кадра с учётом наложения
    function drawFrame(ctx, img, overlayImg, angle, fitMode, overlayEnabled, overlayOpacity, overlayScale, hideHole) {
        const size = 300;
        ctx.clearRect(0, 0, size, size);
        ctx.fillStyle = '#0a0a0a';
        ctx.fillRect(0, 0, size, size);

        // ---- Рисуем основное изображение (внутри маски) ----
        ctx.save();
        ctx.beginPath();
        ctx.arc(size/2, size/2, size/2, 0, 2 * Math.PI);
        ctx.clip();

        ctx.translate(size/2, size/2);
        ctx.rotate(angle);
        ctx.translate(-size/2, -size/2);

        // Масштабирование основного изображения
        const imgW = img.naturalWidth;
        const imgH = img.naturalHeight;
        let drawWidth, drawHeight, offsetX, offsetY;

        if (fitMode === 'cover') {
            const scale = Math.max(size / imgW, size / imgH);
            drawWidth = imgW * scale;
            drawHeight = imgH * scale;
            offsetX = (size - drawWidth) / 2;
            offsetY = (size - drawHeight) / 2;
        } else {
            const scale = Math.min(size / imgW, size / imgH);
            drawWidth = imgW * scale;
            drawHeight = imgH * scale;
            offsetX = (size - drawWidth) / 2;
            offsetY = (size - drawHeight) / 2;
        }

        ctx.drawImage(img, offsetX, offsetY, drawWidth, drawHeight);
        ctx.restore();

        // ---- Рисуем этикетку поверх (если включено и загружена) ----
        if (overlayEnabled && overlayImg) {
            ctx.save();
            ctx.beginPath();
            ctx.arc(size/2, size/2, size/2, 0, 2 * Math.PI);
            ctx.clip();

            ctx.translate(size/2, size/2);
            ctx.rotate(angle);
            ctx.translate(-size/2, -size/2);

            const oW = overlayImg.naturalWidth;
            const oH = overlayImg.naturalHeight;
            const targetW = oW * overlayScale;
            const targetH = oH * overlayScale;
            const offsetXOverlay = (size - targetW) / 2;
            const offsetYOverlay = (size - targetH) / 2;

            ctx.globalAlpha = overlayOpacity;
            ctx.drawImage(overlayImg, offsetXOverlay, offsetYOverlay, targetW, targetH);
            ctx.restore();
        }

        // ---- Центральное отверстие (если не скрыто) ----
        if (!hideHole) {
            ctx.beginPath();
            ctx.arc(size/2, size/2, 20, 0, 2 * Math.PI);
            ctx.fillStyle = '#0a0a0a';
            ctx.fill();
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
            ctx.lineWidth = 4;
            ctx.stroke();
        }
    }

    // Создание GIF
    createGifBtn.addEventListener('click', async function() {
        const frames = parseInt(frameCountSlider.value);
        const fps = parseInt(fpsSlider.value);
        const fitMode = fitModeSelect.value;
        const overlayEnabled = enableOverlay.checked;
        const overlayOpacity = parseFloat(opacitySlider.value);
        const overlayScale = parseFloat(scaleSlider.value);
        const hideHole = hideCenterLabel.checked;

        // Проверка основного изображения
        if (!coverImage.complete || coverImage.naturalWidth === 0) {
            alert('Пожалуйста, выберите основное изображение');
            return;
        }

        if (overlayEnabled && !overlayImage) {
            alert('Включено наложение, но этикетка не загружена. Загрузите изображение или отключите опцию.');
            return;
        }

        downloadContainer.style.display = 'none';
        progress.style.display = 'block';
        status.style.display = 'block';
        status.textContent = '⏳ Подготовка...';
        createGifBtn.disabled = true;
        progressFill.style.width = '0%';

        const canvas = document.createElement('canvas');
        canvas.width = 300;
        canvas.height = 300;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });

        const gif = new GIF({
            workers: 2,
            quality: 10,
            width: 300,
            height: 300,
            workerScript: workerUrl
        });

        let frameCount = 0;
        const totalFrames = frames;

        for (let i = 0; i < totalFrames; i++) {
            const angle = (i / totalFrames) * Math.PI * 2;
            drawFrame(ctx, coverImage, overlayImage, angle, fitMode,
                      overlayEnabled, overlayOpacity, overlayScale, hideHole);
            gif.addFrame(canvas, { delay: 1000 / fps, copy: true });

            frameCount++;
            const percent = Math.round((frameCount / totalFrames) * 100);
            progressFill.style.width = percent + '%';
            status.textContent = `⏳ Создание GIF... ${percent}%`;

            await new Promise(resolve => setTimeout(resolve, 10));
        }

        gif.on('finished', function(blob) {
            progress.style.display = 'none';
            status.style.display = 'none';
            createGifBtn.disabled = false;

            const url = URL.createObjectURL(blob);
            downloadLink.href = url;
            downloadLink.download = 'disc-rotation.gif';
            downloadContainer.style.display = 'block';

            downloadLink.onclick = function() {
                setTimeout(() => URL.revokeObjectURL(url), 1000);
            };
        });

        gif.render();
    });

    // Очистка worker URL при выгрузке страницы
    window.addEventListener('beforeunload', function() {
        URL.revokeObjectURL(workerUrl);
    });
})();