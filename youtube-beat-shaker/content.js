let audioCtx = null;
let analyser = null;
let source = null;
let shakerInterval = null; 

let smoothScale = 1, smoothX = 0, smoothY = 0, smoothRot = 0, smoothShadow = 0, smoothGlow = 0;
let lastVolume = 0, averageVolume = 30, beatCounter = 0;
let isMusicVideo = false;

const initCheck = setInterval(() => {
  const video = document.querySelector('video');
  if (video) {
    clearInterval(initCheck);
    setupBeatShaker(video);
  }
}, 1000);

function setupBeatShaker(video) {
  const playerContainer = document.querySelector('.html5-video-player');
  let edgeOverlay = document.getElementById('beat-shaker-edge-overlay');
  
  if (playerContainer && !edgeOverlay) {
    playerContainer.style.overflow = 'hidden';
    edgeOverlay = document.createElement('div');
    edgeOverlay.id = 'beat-shaker-edge-overlay';
    Object.assign(edgeOverlay.style, {
      position: 'absolute', top: '0', left: '0', width: '100%', height: '100%',
      pointerEvents: 'none', zIndex: '1', boxShadow: 'inset 0 0 0px rgba(255,255,255,0)',
      transform: 'translateZ(0)', willChange: 'box-shadow, transform'
    });
    playerContainer.appendChild(edgeOverlay);
  }

  video.style.willChange = 'transform';
  video.style.transform = 'translateZ(0)';

  function checkVideoCategory() {
    if (window.location.hostname.includes("://youtube.com")) {
      isMusicVideo = true;
      return;
    }

    try {
      const scripts = document.querySelectorAll('script');
      for (let script of scripts) {
        if (script.textContent.includes('ytInitialPlayerResponse')) {
          const jsonStr = script.textContent.split('var ytInitialPlayerResponse = ')?.[1]?.split('};')[0] + '}';
          const data = JSON.parse(jsonStr);
          const category = data?.videoDetails?.category;

          if (category === "Music") {
            isMusicVideo = true;
            return;
          }
        }
      }
    } catch (e) {
      const metaCategory = document.querySelector('meta[itemprop="genre"]');
      if (metaCategory && metaCategory.content === "Music") {
        isMusicVideo = true;
        return;
      }
    }
    isMusicVideo = false;
    resetEffects(video, edgeOverlay);
  }

  function resetEffects(v, o) {
    if (v) v.style.transform = "scale(1) translate(0px, 0px) rotate(0deg)";
    if (o) o.style.boxShadow = "inset 0 0 0px rgba(255, 255, 255, 0)";
    smoothScale = 1; smoothX = 0; smoothY = 0; smoothRot = 0; smoothShadow = 0; smoothGlow = 0;
    if (shakerInterval) {
      clearInterval(shakerInterval);
      shakerInterval = null;
    }
  }

  const startAnalysis = () => {
    if (!isMusicVideo || audioCtx) return;
    try {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64; 

      source = audioCtx.createMediaElementSource(video);
      source.connect(analyser);
      analyser.connect(audioCtx.destination);

      manageLifecycle(video, edgeOverlay);
    } catch (e) {
      console.log("Error context initialization");
    }
  };

  let currentUrl = location.href;
  setInterval(() => {
    if (location.href !== currentUrl) {
      currentUrl = location.href;
      checkVideoCategory();
      if (isMusicVideo && !video.paused) startAnalysis();
    }
  }, 1000);

  checkVideoCategory();
  video.addEventListener('play', startAnalysis);
  video.addEventListener('click', startAnalysis);
  document.addEventListener('click', startAnalysis, { once: true });
  if (!video.paused) startAnalysis();
}

function manageLifecycle(video, edgeOverlay) {
  const toggleLoop = () => {
    if (!isMusicVideo || document.hidden || video.paused) {
      if (shakerInterval) {
        clearInterval(shakerInterval);
        shakerInterval = null;
      }
      video.style.transform = "scale(1) translate(0px, 0px) rotate(0deg)";
      edgeOverlay.style.boxShadow = "inset 0 0 0px rgba(255,255,255,0)";
    } else if (!shakerInterval && isMusicVideo) {
      shakerInterval = setInterval(() => renderFrame(video, edgeOverlay), 20); 
    }
  };

  document.addEventListener('visibilitychange', toggleLoop);
  video.addEventListener('play', toggleLoop);
  video.addEventListener('pause', toggleLoop);
  toggleLoop();
}

const dataArray = new Uint8Array(32);

function renderFrame(video, edgeOverlay) {
  if (!isMusicVideo || !analyser || !edgeOverlay) return;
  analyser.getByteFrequencyData(dataArray);

  let bassVolume = (dataArray[0] + dataArray[1] + dataArray[2] + dataArray[3] + dataArray[4]) * 0.20;
  let calmVolume = (dataArray[4] + dataArray[5] + dataArray[6] + dataArray[7]) * 0.25;

  const attack = bassVolume - lastVolume;
  lastVolume = bassVolume;
  averageVolume += (bassVolume - averageVolume) * 0.008;

  let targetScale = 1, targetX = 0, targetY = 0, targetRot = 0, targetShadow = 0, targetGlow = 0;
  let transitionTime = "0.14s";
  let isStrikeActive = false;

  if (calmVolume > 20) {
    let calmIntensity = Math.min(calmVolume / 140, 1);
    let waveTime = performance.now() * 0.0035;
    let waveSin = Math.sin(waveTime);
    
    targetX = waveSin * (calmIntensity * 7); 
    targetY = (Math.cos(waveTime * 2) - 1) * (calmIntensity * 2.5); 
    targetRot = waveSin * (calmIntensity * 1.2); 
    targetScale = 1 - (calmIntensity * 0.01);
  }

  if (bassVolume > averageVolume + 6 && bassVolume > 30) {
    let intensity = (bassVolume - averageVolume) * 0.022;
    if (intensity > 1) intensity = 1;

    targetScale = Math.min(targetScale, 1 - (intensity * 0.16)); 
    targetShadow = Math.max(targetShadow, intensity * 95); 
    targetGlow = Math.max(targetGlow, intensity * 0.30);

    if (attack > 4) {
      beatCounter++;
      isStrikeActive = true;
      let shakeIntensity = intensity * 1.2;
      
      if (beatCounter % 4 === 1) { 
        targetX += shakeIntensity * 20;   
        targetRot += shakeIntensity * 2.8; 
      } else if (beatCounter % 4 === 2) { 
        targetX -= shakeIntensity * 20;  
        targetRot -= shakeIntensity * 2.8; 
      } else if (beatCounter % 4 === 3) { 
        targetY -= shakeIntensity * 14;  
      } else { 
        targetY += shakeIntensity * 14;   
      }
      transitionTime = "0.05s"; 
    }
  }

  let lerpFactor = isStrikeActive ? 0.42 : 0.14;

  smoothScale += (targetScale - smoothScale) * 0.14; 
  smoothX += (targetX - smoothX) * finalLerpFactor(targetX, smoothX, lerpFactor);
  smoothY += (targetY - smoothY) * finalLerpFactor(targetY, smoothY, lerpFactor);
  smoothRot += (targetRot - smoothRot) * finalLerpFactor(targetRot, smoothRot, lerpFactor);
  smoothShadow += (targetShadow - smoothShadow) * 0.14;
  smoothGlow += (targetGlow - smoothGlow) * 0.14;

  video.style.transition = `transform ${transitionTime} cubic-bezier(0.2, 0.6, 0.35, 1)`;
  edgeOverlay.style.transition = `box-shadow ${transitionTime} cubic-bezier(0.2, 0.6, 0.35, 1), transform ${transitionTime} cubic-bezier(0.2, 0.6, 0.35, 1)`;

  video.style.transform = `scale(${smoothScale}) translate(${smoothX}px, ${smoothY}px) rotate(${smoothRot}deg) translateZ(0)`;
  edgeOverlay.style.boxShadow = `inset 0 0 ${smoothShadow}px rgba(255, 255, 255, ${smoothGlow})`;
  edgeOverlay.style.transform = `scale(${1 / smoothScale}) translate(${-smoothX}px, ${-smoothY}px) rotate(${-smoothRot}deg) translateZ(0)`;
}

function finalLerpFactor(target, smooth, currentLerp) {
  return (target === 0 && Math.abs(smooth) > 0.1) ? 0.11 : currentLerp;
}
