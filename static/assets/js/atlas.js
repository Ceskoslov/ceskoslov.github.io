(function () {
  const root = document.documentElement;
  const atlasBackground = document.querySelector('[data-atlas-background]');
  const heroSpecimen = document.querySelector('[data-hero-specimen]');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const atlasMotion = {
    get matches() { return reducedMotion.matches || root.dataset.atlasMode === 'quiet'; },
    addEventListener: function (type, listener) {
      addMediaListener(reducedMotion, listener);
      document.addEventListener('atlas-mode-change', listener);
    }
  };
  let initialized = false;

  function initialize() {
    if (initialized || root.dataset.atlasMode === 'quiet') return;
    initialized = true;
    try {
      const atlas = atlasBackground || heroSpecimen ? makeContourAtlas(getSessionSeed()) : null;
      if (atlasBackground && atlas) initPageAtlasBackground(atlasBackground, atlas, atlasMotion);
      if (heroSpecimen && atlas) initHeroSpecimen(heroSpecimen, atlas, atlasMotion);
    } catch (error) {
      // Decorative rendering must never prevent reading or navigation.
      root.classList.remove('has-atlas-motion');
      root.classList.add('atlas-unavailable');
    }
  }
  document.addEventListener('atlas-mode-change', initialize);
  if ('requestIdleCallback' in window) requestIdleCallback(initialize, { timeout: 1200 });
  else setTimeout(initialize, 0);

  function initHeroSpecimen(canvas, atlasData, reducedMotion) {
    const frame = canvas.parentElement;
    const renderer = createAtlasHeatRenderer(atlasData, canvas, { profile: 'specimen' });
    canvas = renderer.canvas;
    const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
    let width = 1;
    let height = 1;
    let currentX = 0;
    let currentY = 0;
    let targetX = 0;
    let targetY = 0;
    let currentEnergy = 0.42;
    let targetEnergy = 0.42;
    let phase = (atlasData.seed % 997) / 997 * Math.PI * 2;
    let frameId = 0;
    let resizeObserver = null;

    measure();
    syncInteraction();
    canvas.addEventListener('webglcontextrestored', syncInteraction);
    addMediaListener(reducedMotion, syncInteraction);
    addMediaListener(systemTheme, refreshPalette);

    if ('ResizeObserver' in window && frame) {
      resizeObserver = new ResizeObserver(measure);
      resizeObserver.observe(frame);
    } else {
      window.addEventListener('resize', measure, { passive: true });
    }

    if ('MutationObserver' in window) {
      new MutationObserver(refreshPalette).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    }

    function measure() {
      const bounds = frame ? frame.getBoundingClientRect() : canvas.getBoundingClientRect();
      width = Math.max(bounds.width, 1);
      height = Math.max(bounds.height, 1);
      const ratioLimit = width < 460 ? 1 : 1.5;
      renderer.resize(width, height, Math.min(window.devicePixelRatio || 1, ratioLimit));
      currentX = targetX = width * 0.5;
      currentY = targetY = height * 0.5;
      draw();
    }

    function draw() {
      renderer.render(currentX, currentY, currentEnergy, phase, 0, 0, width < 300 ? 25 : 31);
    }

    function refreshPalette() {
      renderer.refreshPalette();
      draw();
    }

    function handlePointer(event) {
      if (reducedMotion.matches || (event.pointerType && event.pointerType !== 'mouse' && event.pointerType !== 'pen')) return;
      const bounds = canvas.getBoundingClientRect();
      targetX = clamp(event.clientX - bounds.left, 0, width);
      targetY = clamp(event.clientY - bounds.top, 0, height);
      targetEnergy = 0.78;
      requestFrame();
    }

    function clearPointer() {
      targetX = width * 0.5;
      targetY = height * 0.5;
      targetEnergy = 0.42;
      requestFrame();
    }

    function renderFrame() {
      frameId = 0;
      currentX = lerp(currentX, targetX, 0.14);
      currentY = lerp(currentY, targetY, 0.14);
      currentEnergy = lerp(currentEnergy, targetEnergy, 0.1);
      phase += Math.abs(currentEnergy - 0.42) * 0.035;
      draw();

      if (
        Math.abs(currentX - targetX) > 0.12 ||
        Math.abs(currentY - targetY) > 0.12 ||
        Math.abs(currentEnergy - targetEnergy) > 0.002
      ) requestFrame();
    }

    function requestFrame() {
      if (!frameId && !document.hidden && !reducedMotion.matches && renderer.supportsMotion()) frameId = requestAnimationFrame(renderFrame);
    }

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { cancelAnimationFrame(frameId); frameId = 0; }
      else syncInteraction();
    });

    function syncInteraction() {
      cancelAnimationFrame(frameId);
      frameId = 0;
      canvas.removeEventListener('pointermove', handlePointer);
      canvas.removeEventListener('pointerleave', clearPointer);
      targetX = currentX = width * 0.5;
      targetY = currentY = height * 0.5;
      targetEnergy = currentEnergy = reducedMotion.matches ? 0.34 : 0.42;

      if (!reducedMotion.matches && renderer.supportsMotion()) {
        canvas.addEventListener('pointermove', handlePointer, { passive: true });
        canvas.addEventListener('pointerleave', clearPointer, { passive: true });
      }

      draw();
    }
  }

  function initPageAtlasBackground(canvas, atlasData, reducedMotion) {
    const renderer = createAtlasHeatRenderer(atlasData, canvas);
    canvas = renderer.canvas;
    const readout = document.querySelector('[data-atlas-readout]');
    const readoutX = readout ? readout.querySelector('[data-atlas-x]') : null;
    const readoutY = readout ? readout.querySelector('[data-atlas-y]') : null;
    const readoutAltitude = readout ? readout.querySelector('[data-atlas-alt]') : null;
    const postContent = document.querySelector('.post-content');
    const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
    const isHome = document.body.classList.contains('page-home');
    const isPost = document.body.classList.contains('page-post');
    const drift = isHome ? 0.18 : isPost ? 0.06 : 0.1;
    let width = 1;
    let height = 1;
    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let pointerActive = false;
    let scrollTargetX = 0;
    let scrollTargetY = 0;
    let scrollCurrentX = 0;
    let scrollCurrentY = 0;
    let frameId = 0;

    measure();
    syncInteraction();
    canvas.addEventListener('webglcontextrestored', syncInteraction);
    window.addEventListener('resize', handleResize, { passive: true });
    addMediaListener(reducedMotion, syncInteraction);
    addMediaListener(systemTheme, refreshPalette);
    if ('MutationObserver' in window) {
      new MutationObserver(refreshPalette).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    }

    function measure() {
      width = Math.max(window.innerWidth, 1);
      height = Math.max(window.innerHeight, 1);
      renderer.resize(width, height, window.devicePixelRatio || 1);
      currentX = targetX = width / 2;
      currentY = targetY = height / 2;
      updateScrollTargets(true);
      drawField();
      updateReadout();
    }

    function drawField() {
      renderer.render(currentX, currentY, 0, 0, scrollCurrentX, scrollCurrentY);
    }

    function renderFrame() {
      frameId = 0;
      currentX = lerp(currentX, targetX, 0.2);
      currentY = lerp(currentY, targetY, 0.2);
      scrollCurrentX = lerp(scrollCurrentX, scrollTargetX, 0.12);
      scrollCurrentY = lerp(scrollCurrentY, scrollTargetY, 0.12);
      drawField();
      updateReadout();

      if (
        Math.abs(currentX - targetX) > 0.15 ||
        Math.abs(currentY - targetY) > 0.15 ||
        Math.abs(scrollCurrentX - scrollTargetX) > 0.0001 ||
        Math.abs(scrollCurrentY - scrollTargetY) > 0.0001
      ) requestFrame();
    }

    function handlePointer(event) {
      if (reducedMotion.matches || (event.pointerType && event.pointerType !== 'mouse' && event.pointerType !== 'pen')) return;
      if (isPost && postContent && event.target instanceof Node && postContent.contains(event.target)) {
        clearPointer();
        return;
      }

      pointerActive = true;
      targetX = clamp(event.clientX, 0, width);
      targetY = clamp(event.clientY, 0, height);
      requestFrame();
    }

    function clearPointer() {
      if (!pointerActive) return;
      pointerActive = false;
      targetX = width / 2;
      targetY = height / 2;
      requestFrame();
    }

    function handleScroll() {
      updateScrollTargets(false);
      requestFrame();
    }

    function updateScrollTargets(immediate) {
      const scrollHeight = Math.max(document.documentElement.scrollHeight - height, 1);
      const progress = reducedMotion.matches ? 0.5 : clamp(window.scrollY / scrollHeight, 0, 1);
      scrollTargetY = reducedMotion.matches ? 0 : (progress - 0.5) * drift;
      scrollTargetX = reducedMotion.matches ? 0 : Math.sin(progress * Math.PI * 2) * drift * 0.1;

      if (immediate) {
        scrollCurrentX = scrollTargetX;
        scrollCurrentY = scrollTargetY;
      }
    }

    function requestFrame() {
      if (!frameId && !document.hidden && !reducedMotion.matches && renderer.supportsMotion()) frameId = requestAnimationFrame(renderFrame);
    }

    function handleResize() {
      measure();
      requestFrame();
    }

    function refreshPalette() {
      renderer.refreshPalette();
      drawField();
    }

    function updateReadout() {
      if (!readout) return;
      const normalizedX = clamp(currentX / width, 0, 1);
      const normalizedY = clamp(currentY / height, 0, 1);
      const displayAspect = width / height;
      const atlasAspect = 1.6;
      let mapX = normalizedX;
      let mapY = normalizedY;
      if (displayAspect > atlasAspect) mapY = (mapY - 0.5) * atlasAspect / displayAspect + 0.5;
      else mapX = (mapX - 0.5) * displayAspect / atlasAspect + 0.5;
      mapX += scrollCurrentX;
      mapY += scrollCurrentY;
      const altitude = Math.round(atlasData.sample(clamp(mapX, 0, 1), clamp(mapY, 0, 1)) * 2400);

      readout.classList.toggle('is-active', !reducedMotion.matches && pointerActive);
      if (readoutX) readoutX.textContent = (clamp(mapX, 0, 1) * 100).toFixed(2).padStart(6, '0');
      if (readoutY) readoutY.textContent = (clamp(mapY, 0, 1) * 100).toFixed(2).padStart(6, '0');
      if (readoutAltitude) readoutAltitude.textContent = String(altitude).padStart(4, '0');
    }

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { cancelAnimationFrame(frameId); frameId = 0; }
      else syncInteraction();
    });

    function syncInteraction() {
      cancelAnimationFrame(frameId);
      frameId = 0;
      window.removeEventListener('pointermove', handlePointer);
      window.removeEventListener('scroll', handleScroll);
      document.documentElement.removeEventListener('pointerleave', clearPointer);
      pointerActive = false;
      targetX = width / 2;
      targetY = height / 2;
      currentX = targetX;
      currentY = targetY;
      updateScrollTargets(true);
      if (!reducedMotion.matches && renderer.supportsMotion()) {
        window.addEventListener('pointermove', handlePointer, { passive: true });
        window.addEventListener('scroll', handleScroll, { passive: true });
        document.documentElement.addEventListener('pointerleave', clearPointer, { passive: true });
      }
      updateReadout();
      drawField();
    }
  }

  // One height field for the projected surface and the static, back-to-front drawing.
  function buildRelief(atlas) {
    // 340 × 192 stays within WebGL 1's 16-bit element index limit.
    const columns = 340;
    const rows = 192;
    const points = new Float32Array(columns * rows * 3);
    const indices = new Uint16Array((columns - 1) * (rows - 1) * 6);
    let offset = 0;
    for (let j = 0; j < rows; j++) {
      const z = j / (rows - 1);
      // Lower the nearest rows below the viewport even at maximum scroll.
      const taper = clamp((1 - z) / 0.12, 0, 1);
      for (let i = 0; i < columns; i++) {
        const u = i / (columns - 1);
        const x = (u - 0.5) * 3;
        const k = j * columns + i;
        const height = atlas.sample(u, z);
        // Branches follow the flanks of each main ridge into the valley.
        const crest = 1.05 - 0.45 * z + 0.105 * Math.sin(15 * z + Math.sign(x));
        const offsetFromCrest = Math.abs(x) - crest;
        const ridge = Math.exp(-Math.pow(offsetFromCrest / 0.25, 2));
        const branch = Math.exp(-Math.pow((offsetFromCrest + 0.23 + 0.055 * Math.cos(19 * z + x * 4)) / 0.105, 2));
        const channel = Math.sin(39 * x + 22 * z + 2.6 * Math.sin(14 * z - 6 * x));
        const fold = 0.11 * Math.sin(22 * z + 4 * x)
          + 0.043 * channel
          + 0.012 * Math.sin(103 * x + 63 * z + channel * 1.7)
          + 0.009 * Math.sin(53 * x + z * 18);
        points[k * 3] = x;
        points[k * 3 + 1] = z;
        points[k * 3 + 2] = taper * (0.24 + ridge + branch * 0.39) * (0.13 + height * 0.65 + fold);
        if (i && j) {
          indices[offset++] = k - columns - 1;
          indices[offset++] = k - columns;
          indices[offset++] = k;
          indices[offset++] = k;
          indices[offset++] = k - 1;
          indices[offset++] = k - columns - 1;
        }
      }
    }
    return { columns, rows, points, indices };
  }

  const reliefVertex = `
    attribute vec3 a_position;
    uniform vec2 u_resolution, u_focus, u_scroll_offset;
    uniform float u_relief;
    varying highp vec2 v_surface;
    void main() {
      vec2 eye = u_focus / u_resolution - 0.5;
      float z = a_position.y - u_scroll_offset.y * 0.47;
      float w = 1.3 - 0.6 * z;
      float lift = a_position.z * u_relief * min(1.0, 0.48 + u_resolution.x / u_resolution.y * 0.45);
      float x = a_position.x - u_scroll_offset.x + eye.x * (lift * 0.13 + (z - 0.5) * 0.06);
      float y = 1.55 - 3.25 * z + lift * (1.0 - eye.y * 0.13);
      gl_Position = vec4(x, y, 0.5 - z, w);
      v_surface = a_position.yz;
    }
  `;

  const reliefFragment = `
    #extension GL_OES_standard_derivatives : enable
    precision highp float;
    uniform vec3 u_terrain_high, u_terrain_line;
    uniform vec2 u_resolution;
    varying highp vec2 v_surface;
    void main() {
      // Filter the projected transects in screen space, including steep slopes.
      float row = (v_surface.x - v_surface.y * 0.68) * clamp(u_resolution.y / 3.15, 110.0, 360.0);
      float span = max(fwidth(row), 0.001);
      float line = 1.0 - smoothstep(0.02, 0.79, abs(fract(row + 0.5) - 0.5) / span);
      // Emphasize every fifth contour without changing the spacing in the center.
      float major = 1.0 - smoothstep(0.05, 1.2, abs(fract(row / 5.0 + 0.5) - 0.5) * 5.0 / span);
      float slope = clamp(dFdx(v_surface.y) * u_resolution.x * 0.09, -1.0, 1.0);
      float edge = smoothstep(0.04, 0.42, v_surface.y);
      float ink = (0.27 + 0.50 * edge) * (0.72 * line + 0.72 * major) + edge * (0.13 + 0.12 * slope);
      gl_FragColor = vec4(mix(u_terrain_high, u_terrain_line, min(ink, 1.0)), 1.0);
    }
  `;

  function createAtlasHeatRenderer(atlasData, targetCanvas, options) {
    const isSpecimen = Boolean(options && options.profile === 'specimen');
    const mesh = isSpecimen ? null : buildRelief(atlasData);
    const reliefScale = document.body.classList.contains('page-post') ? 0.4 : 1;
    let buffer = targetCanvas || document.createElement('canvas');
    let gl = buffer.getContext('webgl', {
      alpha: true,
      antialias: false,
      depth: !isSpecimen,
      preserveDrawingBuffer: !targetCanvas,
      powerPreference: 'low-power'
    }) || buffer.getContext('experimental-webgl', {
      alpha: true,
      antialias: false,
      depth: !isSpecimen,
      preserveDrawingBuffer: !targetCanvas
    });
    let program = gl ? createProgram(gl) : null;
    let context = null;
    let displayWidth = 1;
    let displayHeight = 1;
    let pixelRatio = 1;
    let imageData = null;
    let baseField = null;
    let terrainLowColor = [38, 54, 58];
    let terrainHighColor = [228, 232, 227];
    let terrainLineColor = [82, 105, 111];
    let surveyColor = [184, 68, 53];
    const hillValues = new Float32Array(atlasData.hills.length * 4);
    let locations = null;
    let contextLost = false;
    let fallbackDirty = true;
    let lastRender = null;

    atlasData.hills.forEach(function (hill, index) {
      hillValues[index * 4] = hill.x;
      hillValues[index * 4 + 1] = hill.y;
      hillValues[index * 4 + 2] = hill.radius;
      hillValues[index * 4 + 3] = hill.strength;
    });

    function configureProgram() {
      gl.useProgram(program);
      const vertices = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
      if (mesh) {
        gl.bufferData(gl.ARRAY_BUFFER, mesh.points, gl.STATIC_DRAW);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
        gl.enable(gl.DEPTH_TEST);
        gl.uniform1f(gl.getUniformLocation(program, 'u_relief'), reliefScale);
      } else {
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
          -1, -1, 1, -1, -1, 1,
          -1, 1, 1, -1, 1, 1
        ]), gl.STATIC_DRAW);
      }
      const position = gl.getAttribLocation(program, 'a_position');
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, mesh ? 3 : 2, gl.FLOAT, false, 0, 0);
      locations = {
        resolution: gl.getUniformLocation(program, 'u_resolution'),
        focus: gl.getUniformLocation(program, 'u_focus'),
        energy: gl.getUniformLocation(program, 'u_energy'),
        phase: gl.getUniformLocation(program, 'u_phase'),
        scrollOffset: gl.getUniformLocation(program, 'u_scroll_offset'),
        contourDensity: gl.getUniformLocation(program, 'u_contour_density'),
        specimen: gl.getUniformLocation(program, 'u_specimen'),
        minimum: gl.getUniformLocation(program, 'u_minimum'),
        range: gl.getUniformLocation(program, 'u_range'),
        hills: gl.getUniformLocation(program, 'u_hills[0]'),
        terrainLow: gl.getUniformLocation(program, 'u_terrain_low'),
        terrainHigh: gl.getUniformLocation(program, 'u_terrain_high'),
        terrainLine: gl.getUniformLocation(program, 'u_terrain_line'),
        survey: gl.getUniformLocation(program, 'u_survey')
      };
      gl.uniform1f(locations.minimum, atlasData.minimum);
      gl.uniform1f(locations.range, atlasData.range);
      gl.uniform4fv(locations.hills, hillValues);
    }

    if (gl && program) {
      configureProgram();
      buffer.addEventListener('webglcontextlost', function (event) {
        event.preventDefault();
        contextLost = true;
        buffer.style.visibility = 'hidden';
      });
      buffer.addEventListener('webglcontextrestored', function () {
        program = createProgram(gl);
        if (!program) return;
        configureProgram();
        gl.viewport(0, 0, buffer.width, buffer.height);
        contextLost = false;
        buffer.style.visibility = '';
        refreshPalette();
        if (lastRender) render.apply(null, lastRender);
      });
    } else {
      const webglWasUnavailable = !gl;
      gl = null;
      if (!webglWasUnavailable && targetCanvas) {
        buffer = targetCanvas.cloneNode(false);
        targetCanvas.replaceWith(buffer);
      } else if (!webglWasUnavailable) {
        buffer = document.createElement('canvas');
      }
      context = buffer.getContext('2d', { willReadFrequently: true });
    }
    buffer.dataset.atlasRenderer = gl ? 'webgl' : 'static';

    function resize(width, height, ratio) {
      displayWidth = Math.max(width, 1);
      displayHeight = Math.max(height, 1);
      // Cap both DPR and total work; CPU fallback is a static, low-resolution field.
      const maxPixels = gl ? 2000000 : 180000;
      pixelRatio = Math.min(ratio || window.devicePixelRatio || 1, gl ? 1.5 : 1,
        Math.sqrt(maxPixels / (displayWidth * displayHeight)));
      buffer.width = Math.max(Math.round(displayWidth * pixelRatio), 1);
      buffer.height = Math.max(Math.round(displayHeight * pixelRatio), 1);

      if (gl) {
        gl.viewport(0, 0, buffer.width, buffer.height);
      } else if (context && !mesh) {
        imageData = context.createImageData(buffer.width, buffer.height);
        baseField = new Float32Array(buffer.width * buffer.height);
        const displayAspect = displayWidth / displayHeight;
        const atlasAspect = 1.6;
        for (let row = 0; row < buffer.height; row += 1) {
          for (let column = 0; column < buffer.width; column += 1) {
            let sampleX = column / Math.max(buffer.width - 1, 1);
            let sampleY = row / Math.max(buffer.height - 1, 1);
            if (displayAspect > atlasAspect) sampleY = (sampleY - 0.5) * atlasAspect / displayAspect + 0.5;
            else sampleX = (sampleX - 0.5) * displayAspect / atlasAspect + 0.5;
            baseField[row * buffer.width + column] = atlasData.sample(
              sampleX,
              sampleY
            );
          }
        }
      }

      refreshPalette();
    }

    function refreshPalette() {
      fallbackDirty = true;
      const styles = getComputedStyle(buffer);
      terrainLowColor = parseColor(styles.getPropertyValue('--terrain-low'), [38, 54, 58]);
      terrainHighColor = parseColor(styles.getPropertyValue('--terrain-high'), [228, 232, 227]);
      terrainLineColor = parseColor(styles.getPropertyValue('--terrain-line'), [82, 105, 111]);
      surveyColor = parseColor(styles.getPropertyValue('--survey-accent'), [184, 68, 53]);
    }

    function render(focusX, focusY, energy, phase, scrollX, scrollY, contourDensity) {
      lastRender = [focusX, focusY, energy, phase, scrollX, scrollY, contourDensity];
      if (contextLost || root.dataset.atlasMode === 'quiet') return;
      if (gl) {
        gl.useProgram(program);
        gl.uniform2f(locations.resolution, displayWidth, displayHeight);
        gl.uniform2f(locations.focus, focusX, focusY);
        gl.uniform1f(locations.energy, energy);
        gl.uniform1f(locations.phase, phase);
        gl.uniform2f(locations.scrollOffset, scrollX || 0, scrollY || 0);
        gl.uniform1f(locations.contourDensity, contourDensity || 24);
        gl.uniform1f(locations.specimen, isSpecimen ? 1 : 0);
        gl.uniform3fv(locations.terrainLow, normalizeColor(terrainLowColor));
        gl.uniform3fv(locations.terrainHigh, normalizeColor(terrainHighColor));
        gl.uniform3fv(locations.terrainLine, normalizeColor(terrainLineColor));
        gl.uniform3fv(locations.survey, normalizeColor(surveyColor));
        if (mesh) {
          gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
          gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_SHORT, 0);
        } else {
          gl.drawArrays(gl.TRIANGLES, 0, 6);
        }
        return;
      }

      if (fallbackDirty) {
        if (mesh) drawStaticRelief();
        else renderCanvasFallback(displayWidth / 2, displayHeight / 2, 0, 0, 0, 0, contourDensity || 24);
        fallbackDirty = false;
      }
    }

    function drawStaticRelief() {
      const { columns, rows, points } = mesh;
      const { width, height } = buffer;
      context.fillStyle = 'rgb(' + terrainHighColor.join(',') + ')';
      context.strokeStyle = 'rgb(' + terrainLineColor.join(',') + ')';
      const scale = reliefScale * Math.min(1, 0.48 + displayWidth / displayHeight * 0.45);
      const step = Math.max(1, Math.round(rows * 2 / height));
      for (let j = 0; j < rows; j += step) {
        context.lineWidth = (j / step) % 5 === 0 ? 0.95 : 0.52;
        const z = j / (rows - 1);
        const w = 1.3 - 0.6 * z;
        context.beginPath();
        for (let i = 0; i < columns; i++) {
          const k = (j * columns + i) * 3;
          const y = 1.55 - 3.25 * z + points[k + 2] * scale;
          context.lineTo((1 + points[k] / w) * width / 2, (1 - y / w) * height / 2);
        }
        context.lineTo(width * 2, height * 2);
        context.lineTo(-width, height * 2);
        context.fill();
        context.stroke();
      }
    }

    function renderCanvasFallback(focusX, focusY, energy, phase, scrollX, scrollY, contourDensity) {
      if (!context || !imageData || !baseField) return;
      const data = imageData.data;
      const radius = Math.max(Math.min(displayWidth, displayHeight) * 0.22, 90);
      const gridFade = clamp(energy * 5, 0, 1);
      const specimenSize = Math.min(displayWidth, displayHeight);
      const specimenLenses = [
        { x: -0.14, y: -0.25, radius: 0.18, scale: 0.52 },
        { x: 0.16, y: -0.03, radius: 0.235, scale: 0.62 },
        { x: 0.02, y: 0.3, radius: 0.27, scale: 0.48 }
      ];

      for (let row = 0; row < buffer.height; row += 1) {
        const pixelY = row / pixelRatio;
        for (let column = 0; column < buffer.width; column += 1) {
          const pixelX = column / pixelRatio;
          let sourceColumn = Math.round(clamp(column + scrollX * buffer.width, 0, buffer.width - 1));
          let sourceRow = Math.round(clamp(row + scrollY * buffer.height, 0, buffer.height - 1));
          let lensMask = 0;
          let lensRing = 0;

          if (isSpecimen) {
            const specimenX = (pixelX - displayWidth * 0.5) / specimenSize;
            const specimenY = (pixelY - displayHeight * 0.5) / specimenSize;
            let activeLens = null;

            specimenLenses.forEach(function (lens) {
              const lensDistance = Math.sqrt(Math.pow(specimenX - lens.x, 2) + Math.pow(specimenY - lens.y, 2));
              const mask = clamp((lens.radius - lensDistance) / 0.015, 0, 1);
              const ring = clamp(1 - Math.abs(lensDistance - lens.radius) / 0.006, 0, 1);
              if (mask >= lensMask) activeLens = lens;
              lensMask = Math.max(lensMask, mask);
              lensRing = Math.max(lensRing, ring);
            });

            if (activeLens && lensMask > 0) {
              const lensCenterX = displayWidth * 0.5 + activeLens.x * specimenSize;
              const lensCenterY = displayHeight * 0.5 + activeLens.y * specimenSize;
              const magnifiedX = lensCenterX + (pixelX - lensCenterX) * activeLens.scale;
              const magnifiedY = lensCenterY + (pixelY - lensCenterY) * activeLens.scale;
              sourceColumn = Math.round(clamp(magnifiedX * pixelRatio, 0, buffer.width - 1));
              sourceRow = Math.round(clamp(magnifiedY * pixelRatio, 0, buffer.height - 1));
            }
          }

          const index = sourceRow * buffer.width + sourceColumn;
          const dx = pixelX - focusX;
          const dy = pixelY - focusY;
          const distance = Math.sqrt(dx * dx + dy * dy);
          const falloff = distance < radius ? Math.pow(1 - distance / radius, 2) : 0;
          const ripple = falloff * Math.sin(distance / radius * Math.PI * 4 - phase) * energy * 0.055;
          let height = clamp(baseField[index] + falloff * energy * 0.18 + ripple, 0, 1);
          if (isSpecimen) height = lerp(height, 1 - height, lensMask * 0.78);
          const localDensity = contourDensity + (isSpecimen ? lensMask * 10 : 0);
          const toneLevels = Math.max(localDensity * 0.68, 12);
          const band = clamp(Math.floor(height * toneLevels) / Math.max(toneLevels - 1, 1), 0, 1);
          const shade = isSpecimen ? 0.06 + band * 0.88 : 0.16 + band * 0.72;
          let color = mixColor(terrainLowColor, terrainHighColor, shade);
          const contour = Math.abs(height * localDensity - Math.round(height * localDensity)) < 0.045;
          if (contour) color = mixColor(color, terrainLineColor, 0.82);
          if (isSpecimen && lensRing > 0) color = mixColor(color, terrainHighColor, lensRing * 0.72);

          const reveal = clamp(1 - distance / radius, 0, 1);
          const longitudeValue = (column / buffer.width + scrollX) * 24;
          const latitudeValue = (row / buffer.height + scrollY) * 16;
          const longitudeUnit = longitudeValue - Math.floor(longitudeValue);
          const latitudeUnit = latitudeValue - Math.floor(latitudeValue);
          const longitude = Math.min(longitudeUnit, 1 - longitudeUnit) < 0.012;
          const latitude = Math.min(latitudeUnit, 1 - latitudeUnit) < 0.012;
          const cross = Math.abs(dx) < 1.25 || Math.abs(dy) < 1.25;
          const localGrid = (longitude || latitude ? 0.72 : 0) * reveal * gridFade;
          const grid = Math.max(localGrid, cross ? gridFade : 0);
          color = mixColor(color, surveyColor, grid);

          const offset = (row * buffer.width + column) * 4;
          data[offset] = color[0];
          data[offset + 1] = color[1];
          data[offset + 2] = color[2];
          data[offset + 3] = 250;
        }
      }

      context.putImageData(imageData, 0, 0);
    }

    function createProgram(webgl) {
      if (mesh && (!webgl.getExtension('OES_standard_derivatives') || !webgl.getContextAttributes().depth)) return null;
      const vertexSource = mesh ? reliefVertex : [
        'attribute vec2 a_position;',
        'varying vec2 v_uv;',
        'void main() {',
        '  v_uv = a_position * 0.5 + 0.5;',
        '  gl_Position = vec4(a_position, 0.0, 1.0);',
        '}'
      ].join('\n');
      const fragmentSource = mesh ? reliefFragment : [
        'precision highp float;',
        'varying vec2 v_uv;',
        'uniform vec2 u_resolution;',
        'uniform vec2 u_focus;',
        'uniform float u_energy;',
        'uniform float u_phase;',
        'uniform float u_minimum;',
        'uniform float u_range;',
        'uniform vec4 u_hills[' + atlasData.hills.length + '];',
        'uniform vec2 u_scroll_offset;',
        'uniform float u_contour_density;',
        'uniform float u_specimen;',
        'uniform vec3 u_terrain_low;',
        'uniform vec3 u_terrain_high;',
        'uniform vec3 u_terrain_line;',
        'uniform vec3 u_survey;',
        'const float PI = 3.141592653589793;',
        'float terrain(vec2 uv) {',
        '  float warpedX = uv.x + sin((uv.y * 5.3 + uv.x * 1.7) * PI) * 0.035 + sin(uv.y * 13.1 * PI) * 0.012;',
        '  float warpedY = uv.y + sin((uv.x * 4.7 - uv.y * 1.3) * PI) * 0.04 + cos(uv.x * 11.7 * PI) * 0.014;',
        '  float value = sin((warpedX * 2.7 + warpedY * 0.9) * PI) * 0.09;',
        '  for (int i = 0; i < ' + atlasData.hills.length + '; i++) {',
        '    vec4 hill = u_hills[i];',
        '    vec2 delta = vec2(warpedX, warpedY) - hill.xy;',
        '    value += hill.w * exp(-dot(delta, delta) / (2.0 * hill.z * hill.z));',
        '  }',
        '  value += sin((warpedX * 8.1 - warpedY * 5.7) * PI) * 0.045;',
        '  value += cos((warpedX * 15.2 + warpedY * 10.6) * PI) * 0.018;',
        '  value += sin((warpedX * 23.4 - warpedY * 17.8) * PI) * 0.009;',
        '  float foldA = sin((warpedX * 12.8 + warpedY * 9.6) * PI);',
        '  float foldB = cos((warpedX * 19.7 - warpedY * 14.3 + foldA * 0.18) * PI);',
        '  value += sin((warpedX * 31.7 + warpedY * 22.9 + foldB * 0.42) * PI) * 0.014;',
        '  value += cos((warpedX * 47.3 - warpedY * 36.1 + foldA * 0.28) * PI) * 0.009;',
        '  value += sin((warpedX * 71.9 + warpedY * 58.7 + foldB * 0.2) * PI) * 0.005;',
        '  return clamp((value - u_minimum) / max(u_range, 0.001), 0.0, 1.0);',
        '}',
        'float gridLine(float coordinate, float cells, float width) {',
        '  float unit = fract(coordinate * cells);',
        '  float distanceToLine = min(unit, 1.0 - unit);',
        '  return 1.0 - smoothstep(width, width * 2.4, distanceToLine);',
        '}',
        'void main() {',
        '  vec2 uv = vec2(v_uv.x, 1.0 - v_uv.y);',
        '  vec2 pixel = uv * u_resolution;',
        '  vec2 delta = pixel - u_focus;',
        '  float distanceToFocus = length(delta);',
        '  float radius = max(min(u_resolution.x, u_resolution.y) * 0.22, 90.0);',
        '  float falloff = 1.0 - smoothstep(radius * 0.12, radius, distanceToFocus);',
        '  vec2 direction = delta / max(distanceToFocus, 1.0);',
        '  float wave = sin(distanceToFocus / radius * PI * 4.0 - u_phase);',
        '  float displayAspect = u_resolution.x / u_resolution.y;',
        '  const float atlasAspect = 1.6;',
        '  vec2 mapUv = uv;',
        '  if (displayAspect > atlasAspect) mapUv.y = (uv.y - 0.5) * atlasAspect / displayAspect + 0.5;',
        '  else mapUv.x = (uv.x - 0.5) * displayAspect / atlasAspect + 0.5;',
        '  mapUv += u_scroll_offset;',
        '  vec2 warpedUv = mapUv + direction * wave * falloff * u_energy * 0.026;',
        '  warpedUv += vec2(-direction.y, direction.x) * falloff * u_energy * 0.012;',
        '  float specimenSize = min(u_resolution.x, u_resolution.y);',
        '  vec2 specimenUv = (pixel - u_resolution * 0.5) / specimenSize;',
        '  vec2 specimenDirection = specimenUv / max(length(specimenUv), 0.001);',
        '  warpedUv += specimenDirection * sin(length(specimenUv) * 38.0 - u_phase * 0.25) * u_specimen * u_energy * 0.009;',
        '  float height = terrain(warpedUv);',
        '  float lensDistanceA = length(specimenUv - vec2(-0.14, -0.25));',
        '  float lensDistanceB = length(specimenUv - vec2(0.16, -0.03));',
        '  float lensDistanceC = length(specimenUv - vec2(0.02, 0.30));',
        '  float lensA = 0.0;',
        '  float lensB = 0.0;',
        '  float lensC = 0.0;',
        '  if (u_specimen > 0.5) {',
        '    lensA = 1.0 - smoothstep(0.165, 0.18, lensDistanceA);',
        '    lensB = 1.0 - smoothstep(0.22, 0.235, lensDistanceB);',
        '    lensC = 1.0 - smoothstep(0.255, 0.27, lensDistanceC);',
        '    float sampleA = terrain(vec2(0.30, 0.26) + (warpedUv - vec2(0.30, 0.26)) * 0.52);',
        '    float sampleB = terrain(vec2(0.67, 0.41) + (warpedUv - vec2(0.67, 0.41)) * 0.62);',
        '    float sampleC = terrain(vec2(0.52, 0.72) + (warpedUv - vec2(0.52, 0.72)) * 0.48);',
        '    height = mix(height, 1.0 - sampleA, lensA * 0.78);',
        '    height = mix(height, 1.0 - sampleB, lensB * 0.72);',
        '    height = mix(height, 1.0 - sampleC, lensC * 0.82);',
        '  }',
        '  height = clamp(height + falloff * u_energy * 0.16 + wave * falloff * u_energy * 0.05, 0.0, 1.0);',
        '  float lensMask = max(lensA, max(lensB, lensC)) * u_specimen;',
        '  float contourDensity = max(u_contour_density + lensMask * 10.0, 12.0);',
        '  float toneLevels = max(contourDensity * 0.68, 12.0);',
        '  float band = clamp(floor(height * toneLevels) / max(toneLevels - 1.0, 1.0), 0.0, 1.0);',
        '  float shade = mix(0.16 + band * 0.72, 0.06 + band * 0.88, u_specimen);',
        '  vec3 color = mix(u_terrain_low, u_terrain_high, shade);',
        '  float contourDistance = abs(height * contourDensity - floor(height * contourDensity + 0.5));',
        '  float contour = 1.0 - smoothstep(0.03, 0.068, contourDistance);',
        '  color = mix(color, u_terrain_line, contour * 0.82);',
        '  float lensRingA = 1.0 - smoothstep(0.004, 0.009, abs(lensDistanceA - 0.18));',
        '  float lensRingB = 1.0 - smoothstep(0.004, 0.009, abs(lensDistanceB - 0.235));',
        '  float lensRingC = 1.0 - smoothstep(0.004, 0.009, abs(lensDistanceC - 0.27));',
        '  float lensRing = max(lensRingA, max(lensRingB, lensRingC)) * u_specimen;',
        '  color = mix(color, u_terrain_high, lensRing * 0.72);',
        '  color = mix(color, u_survey, lensRingC * u_specimen * 0.22);',
        '  float longitude = gridLine(warpedUv.x, 24.0, 24.0 / u_resolution.x * 1.0);',
        '  float latitude = gridLine(warpedUv.y, 16.0, 16.0 / u_resolution.y * 1.0);',
        '  float meridian = 1.0 - smoothstep(0.8, 1.8, abs(delta.x));',
        '  float parallel = 1.0 - smoothstep(0.8, 1.8, abs(delta.y));',
        '  float gridReveal = smoothstep(0.02, 0.16, u_energy);',
        '  float localGrid = max(longitude, latitude) * 0.72 * falloff * gridReveal;',
        '  float pageCross = max(meridian, parallel) * gridReveal;',
        '  float surveyGrid = max(localGrid, pageCross);',
        '  color = mix(color, u_survey, clamp(surveyGrid, 0.0, 1.0));',
        '  gl_FragColor = vec4(color, 0.98);',
        '}'
      ].join('\n');
      const vertex = compileShader(webgl, webgl.VERTEX_SHADER, vertexSource);
      const fragment = compileShader(webgl, webgl.FRAGMENT_SHADER, fragmentSource);
      if (!vertex || !fragment) return null;
      const shaderProgram = webgl.createProgram();
      webgl.attachShader(shaderProgram, vertex);
      webgl.attachShader(shaderProgram, fragment);
      webgl.linkProgram(shaderProgram);
      if (!webgl.getProgramParameter(shaderProgram, webgl.LINK_STATUS)) return null;
      return shaderProgram;
    }

    function compileShader(webgl, type, source) {
      const shader = webgl.createShader(type);
      webgl.shaderSource(shader, source);
      webgl.compileShader(shader);
      if (!webgl.getShaderParameter(shader, webgl.COMPILE_STATUS)) return null;
      return shader;
    }

    function parseColor(value, fallback) {
      const normalized = value.trim();
      const hex = normalized.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
      const rgb = normalized.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i);
      if (hex) {
        const code = hex[1].length === 3
          ? hex[1].split('').map(function (character) { return character + character; }).join('')
          : hex[1];
        return [parseInt(code.slice(0, 2), 16), parseInt(code.slice(2, 4), 16), parseInt(code.slice(4, 6), 16)];
      }
      if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
      return fallback;
    }

    function normalizeColor(color) {
      return new Float32Array([color[0] / 255, color[1] / 255, color[2] / 255]);
    }

    function mixColor(from, to, amount) {
      return [
        Math.round(lerp(from[0], to[0], amount)),
        Math.round(lerp(from[1], to[1], amount)),
        Math.round(lerp(from[2], to[2], amount))
      ];
    }

    return {
      canvas: buffer,
      supportsMotion: function () { return Boolean(gl) && !contextLost; },
      resize: resize,
      refreshPalette: refreshPalette,
      render: render
    };
  }

  function getSessionSeed() {
    const key = 'chaos-contour-seed-v1';
    let seed = 0;

    try {
      seed = Number(sessionStorage.getItem(key)) >>> 0;
    } catch (error) {
      seed = 0;
    }

    if (!seed) {
      if (window.crypto && window.crypto.getRandomValues) {
        const values = new Uint32Array(1);
        window.crypto.getRandomValues(values);
        seed = values[0] || 1;
      } else {
        seed = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
      }

      try {
        sessionStorage.setItem(key, String(seed));
      } catch (error) {
        // The in-memory seed still gives this page a stable composition.
      }
    }

    return seed;
  }

  function makeContourAtlas(seed) {
    const random = mulberry32(seed ^ 0x9e3779b9);
    const columns = 128;
    const rows = 84;
    const hillCount = 18;
    const hills = [];
    const values = [];
    let minimum = Infinity;
    let maximum = -Infinity;

    for (let index = 0; index < hillCount; index += 1) {
      const column = index % 6;
      const row = Math.floor(index / 6);
      const isBasin = index % 4 === 3 || (index > 13 && random() > 0.55);
      hills.push({
        x: (column + 0.16 + random() * 0.68) / 6,
        y: (row + 0.14 + random() * 0.72) / 3,
        radius: 0.035 + random() * 0.09,
        strength: isBasin ? -(0.25 + random() * 0.42) : 0.34 + random() * 0.62
      });
    }

    for (let row = 0; row <= rows; row += 1) {
      values[row] = [];
      for (let column = 0; column <= columns; column += 1) {
        const x = column / columns;
        const y = row / rows;
        const warpedX = x + Math.sin((y * 5.3 + x * 1.7) * Math.PI) * 0.035 + Math.sin(y * 13.1 * Math.PI) * 0.012;
        const warpedY = y + Math.sin((x * 4.7 - y * 1.3) * Math.PI) * 0.04 + Math.cos(x * 11.7 * Math.PI) * 0.014;
        let value = Math.sin((warpedX * 2.7 + warpedY * 0.9) * Math.PI) * 0.09;

        hills.forEach(function (hill) {
          const dx = warpedX - hill.x;
          const dy = warpedY - hill.y;
          value += hill.strength * Math.exp(-(dx * dx + dy * dy) / (2 * hill.radius * hill.radius));
        });

        value += Math.sin((warpedX * 8.1 - warpedY * 5.7) * Math.PI) * 0.045;
        value += Math.cos((warpedX * 15.2 + warpedY * 10.6) * Math.PI) * 0.018;
        value += Math.sin((warpedX * 23.4 - warpedY * 17.8) * Math.PI) * 0.009;
        const foldA = Math.sin((warpedX * 12.8 + warpedY * 9.6) * Math.PI);
        const foldB = Math.cos((warpedX * 19.7 - warpedY * 14.3 + foldA * 0.18) * Math.PI);
        value += Math.sin((warpedX * 31.7 + warpedY * 22.9 + foldB * 0.42) * Math.PI) * 0.014;
        value += Math.cos((warpedX * 47.3 - warpedY * 36.1 + foldA * 0.28) * Math.PI) * 0.009;
        value += Math.sin((warpedX * 71.9 + warpedY * 58.7 + foldB * 0.2) * Math.PI) * 0.005;
        values[row][column] = value;
        minimum = Math.min(minimum, value);
        maximum = Math.max(maximum, value);
      }
    }

    values.forEach(function (row) {
      row.forEach(function (value, column) {
        row[column] = (value - minimum) / Math.max(maximum - minimum, 0.001);
      });
    });

    return {
      seed: seed,
      hills: hills,
      minimum: minimum,
      range: Math.max(maximum - minimum, 0.001),
      sample: function (normalizedX, normalizedY) {
        const gridX = clamp(normalizedX, 0, 1) * columns;
        const gridY = clamp(normalizedY, 0, 1) * rows;
        const left = Math.min(Math.floor(gridX), columns - 1);
        const top = Math.min(Math.floor(gridY), rows - 1);
        const amountX = gridX - left;
        const amountY = gridY - top;
        const upper = lerp(values[top][left], values[top][left + 1], amountX);
        const lower = lerp(values[top + 1][left], values[top + 1][left + 1], amountX);
        return lerp(upper, lower, amountY);
      }
    };
  }

  function mulberry32(seed) {
    return function () {
      let value = seed += 0x6d2b79f5;
      value = Math.imul(value ^ value >>> 15, value | 1);
      value ^= value + Math.imul(value ^ value >>> 7, value | 61);
      return ((value ^ value >>> 14) >>> 0) / 4294967296;
    };
  }

  function addMediaListener(query, listener) {
    if (query.addEventListener) query.addEventListener('change', listener);
    else query.addListener(listener);
  }

  function lerp(from, to, amount) {
    return from + (to - from) * amount;
  }

  function clamp(value, minimum, maximum) {
    return Math.min(Math.max(value, minimum), maximum);
  }
})();
