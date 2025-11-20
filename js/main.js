// 视频交互控制脚本

// 配置时间节点和对应的按钮文本
const interactionPoints = [
    { time: 4, buttonText: '点击进入' },
    { time: 19, buttonText: '接受邀请' }
];

// 获取DOM元素
const video = document.getElementById('mainVideo');
const buttonContainer = document.getElementById('buttonContainer');
const interactionBtn = document.getElementById('interactionBtn');
const buttonText = document.getElementById('buttonText');
const loading = document.getElementById('loading');
const errorMessage = document.getElementById('errorMessage');
const retryBtn = document.getElementById('retryBtn');
const audioToggleBtn = document.getElementById('audioToggleBtn');
const audioIcon = document.getElementById('audioIcon');

// 状态管理
let currentInteractionIndex = 0;
let isPausedByInteraction = false;
let hasInteracted = false;
let isMuted = true; // 初始为静音（HTML设置了muted属性），等待JavaScript取消静音
let isVideoEnded = false; // 视频是否已播放结束
let pendingAutoUnmute = false; // 是否需要在播放开始后自动恢复声音
let userMutedAudio = false; // 记录用户是否主动静音

// 移除视频的controls属性（确保不显示原生控制）
if (video) {
    video.removeAttribute('controls');
    video.setAttribute('controlslist', 'nodownload nofullscreen noremoteplayback');
    // 初始化时保持静音状态（HTML中设置了muted），等待自动播放成功后再取消静音
    video.muted = true;
    isMuted = true;
}

// 确保交互按钮容器初始隐藏（会在交互点显示）
if (buttonContainer) {
    buttonContainer.classList.add('hidden');
}

// 更新音乐按钮状态
function updateAudioButton() {
    if (isMuted) {
        audioIcon.textContent = '🎵'; // 静音时显示音乐符号，斜杠由CSS添加
        audioToggleBtn.classList.add('muted');
    } else {
        audioIcon.textContent = '🎵'; // 有声音时显示音乐符号
        audioToggleBtn.classList.remove('muted');
    }
}

// 计算视频实际显示区域并定位按钮到视频画面右上角
function positionAudioButton() {
    if (!video || !audioToggleBtn) return;
    
    const videoRect = video.getBoundingClientRect();
    const videoAspect = 1080 / 1920; // 视频宽高比（竖屏）
    const containerAspect = videoRect.width / videoRect.height;
    
    let videoDisplayWidth, videoDisplayHeight, offsetX, offsetY;
    
    // 计算视频实际显示尺寸（考虑object-fit: contain）
    if (containerAspect > videoAspect) {
        // 容器更宽，视频以高度为准
        videoDisplayHeight = videoRect.height;
        videoDisplayWidth = videoDisplayHeight * videoAspect;
        offsetX = (videoRect.width - videoDisplayWidth) / 2;
        offsetY = 0;
    } else {
        // 容器更高，视频以宽度为准
        videoDisplayWidth = videoRect.width;
        videoDisplayHeight = videoDisplayWidth / videoAspect;
        offsetX = 0;
        offsetY = (videoRect.height - videoDisplayHeight) / 2;
    }
    
    // 计算按钮在视频画面内的位置（右上角，距离边缘12px）
    const buttonSize = audioToggleBtn.offsetWidth || 36;
    const margin = 12;
    
    // 相对于video-wrapper的位置
    const videoWrapper = document.querySelector('.video-wrapper');
    const wrapperRect = videoWrapper.getBoundingClientRect();
    
    const buttonRight = videoRect.right - offsetX - margin;
    const buttonTop = videoRect.top + offsetY + margin;
    
    // 设置按钮位置（相对于video-wrapper）
    audioToggleBtn.style.position = 'absolute';
    audioToggleBtn.style.top = (buttonTop - wrapperRect.top) + 'px';
    audioToggleBtn.style.right = (wrapperRect.right - buttonRight) + 'px';
    // transform会在CSS中通过hover等状态控制，这里不覆盖
}

// 监听窗口大小变化和视频加载，重新定位按钮
function setupAudioButtonPosition() {
    positionAudioButton();
    
    window.addEventListener('resize', positionAudioButton);
    video.addEventListener('loadedmetadata', positionAudioButton);
    video.addEventListener('loadeddata', positionAudioButton);
}

// 音频开关按钮点击事件
audioToggleBtn.addEventListener('click', function() {
    isMuted = !isMuted;
    video.muted = isMuted;
    userMutedAudio = isMuted;
    pendingAutoUnmute = false;
    updateAudioButton();
});


// 检查是否到达交互节点
function checkInteractionPoints() {
    if (currentInteractionIndex >= interactionPoints.length) {
        return;
    }

    const currentPoint = interactionPoints[currentInteractionIndex];
    const currentTime = video.currentTime;
    
    // 检查是否到达或超过交互时间点（允许0.1秒的误差）
    if (currentTime >= currentPoint.time - 0.1 && currentTime < currentPoint.time + 0.5) {
        pauseAtInteractionPoint(currentPoint);
    }
}

// 在交互点暂停
function pauseAtInteractionPoint(point) {
    if (isPausedByInteraction) {
        return; // 已经在暂停状态
    }

    video.pause();
    isPausedByInteraction = true;
    buttonText.textContent = point.buttonText;
    buttonContainer.classList.remove('hidden');
    
    // 确保视频停在准确的时间点
    video.currentTime = point.time;
}

// 继续播放
function continuePlayback() {
    // 如果是初始状态（视频还没开始播放），开始播放视频
    if (video.paused && !isPausedByInteraction && currentInteractionIndex === 0 && video.currentTime < 1) {
        console.log('用户点击开始播放视频');
        console.log('视频状态检查:', {
            readyState: video.readyState,
            paused: video.paused,
            muted: video.muted,
            src: video.currentSrc || video.src,
            networkState: video.networkState
        });
        
        // 检查视频是否已加载足够的资源
        if (video.readyState < 2) {
            console.warn('视频尚未准备好，尝试加载');
            loading.classList.remove('hidden');
            video.load();
            
            // 等待视频加载完成再播放
            const tryPlay = function() {
                if (video.readyState >= 2) {
                    console.log('视频已准备好，开始播放');
                    startInitialPlayback();
                } else {
                    console.log('等待视频加载，readyState:', video.readyState);
                    setTimeout(tryPlay, 100);
                }
            };
            
            video.addEventListener('canplay', tryPlay, { once: true });
            video.addEventListener('canplaythrough', tryPlay, { once: true });
            return;
        }
        
        startInitialPlayback();
        return;
    }
    
    // 如果是交互点暂停，继续播放
    if (!isPausedByInteraction) {
        return;
    }

    buttonContainer.classList.add('hidden');
    isPausedByInteraction = false;
    currentInteractionIndex++;
    video.play().catch(function(error) {
        console.log('继续播放失败:', error);
        handlePlayError('播放被阻止，请再次点击', error);
    });
}

// 开始初始播放（提取出来以便复用）
function startInitialPlayback() {
    buttonContainer.classList.add('hidden');
    loading.classList.add('hidden');
    
    // 记录用户是否希望有声音，如果希望，在成功播放后再自动恢复
    pendingAutoUnmute = !userMutedAudio;
    if (!video.muted) {
        video.muted = true;
        isMuted = true;
        updateAudioButton();
    }
    
    // 移动端为满足自动播放策略，初次触发播放时保持静音
    // 待收到真正的 playing 事件后再自动恢复声音（见下方监听）
    hasInteracted = true;
    
    console.log('尝试播放视频，当前muted状态:', video.muted);
    video.play().then(function() {
        console.log('视频播放成功');
    }).catch(function(error) {
        console.error('播放失败:', error);
        console.error('错误详情:', {
            name: error.name,
            message: error.message,
            readyState: video.readyState,
            networkState: video.networkState,
            error: video.error
        });
        handlePlayError('播放被阻止，请再次点击开启', error);
    });
}

// 视频事件监听
video.addEventListener('loadstart', function() {
    console.log('视频开始加载');
    loading.classList.remove('hidden');
});

video.addEventListener('loadedmetadata', function() {
    console.log('视频元数据加载完成');
    loading.classList.add('hidden');
    // 初始化音频按钮状态
    updateAudioButton();
    // 定位按钮到视频画面内
    positionAudioButton();
    
    console.log('视频信息:', {
        duration: video.duration,
        videoWidth: video.videoWidth,
        videoHeight: video.videoHeight,
        readyState: video.readyState
    });
});

video.addEventListener('loadeddata', function() {
    // 视频数据加载完成
});

video.addEventListener('canplay', function() {
    // 视频可以开始播放
});

video.addEventListener('timeupdate', function() {
    if (!isPausedByInteraction) {
        checkInteractionPoints();
    }
});

video.addEventListener('play', function() {
    loading.classList.add('hidden');
    // 视频开始播放时重置结束标志
    if (isVideoEnded) {
        isVideoEnded = false;
        // 移除重新播放的监听器（避免重复监听）
        // 注意：这里不能直接移除，因为我们需要在ended时重新添加
    }
});

video.addEventListener('pause', function() {
    // 暂停事件处理
});

// 视频结束后点击重新播放的处理函数
function restartVideoOnClick(e) {
    // 如果视频未结束，不处理
    if (!isVideoEnded || !video.ended) {
        return;
    }
    
    // 如果点击的是音频按钮，不重新播放（让音频按钮正常工作）
    if (e.target === audioToggleBtn || (audioToggleBtn && audioToggleBtn.contains(e.target))) {
        return;
    }
    
    // 如果点击的是交互按钮，不重新播放
    if (e.target === interactionBtn || (buttonContainer && buttonContainer.contains(e.target))) {
        return;
    }
    
    // 如果点击的是重试按钮，不重新播放
    if (e.target === retryBtn || (errorMessage && errorMessage.contains(e.target))) {
        return;
    }
    
    // 重新播放视频 - 显示开始按钮
    console.log('重新播放视频');
    video.currentTime = 0; // 重置到开头
    currentInteractionIndex = 0; // 重置交互索引
    isPausedByInteraction = false; // 重置交互暂停状态
    isVideoEnded = false;
    hasShownStartButton = false; // 重置标志，以便显示开始按钮
    
    // 显示开始按钮
    showStartButton();
}

video.addEventListener('ended', function() {
    // 视频播放结束
    console.log('视频播放结束，点击屏幕任意位置可重新播放');
    isVideoEnded = true;
});

video.addEventListener('error', function(e) {
    console.error('视频加载错误:', e);
    console.error('错误详情:', video.error);
    if (video.error) {
        console.error('错误代码:', video.error.code);
        console.error('错误消息:', video.error.message);
        
        // 详细的错误信息
        let errorText = '视频加载失败';
        switch(video.error.code) {
            case video.error.MEDIA_ERR_ABORTED:
                errorText = '视频加载被中止，请检查网络连接';
                break;
            case video.error.MEDIA_ERR_NETWORK:
                errorText = '网络错误，请检查网络连接后重试';
                break;
            case video.error.MEDIA_ERR_DECODE:
                errorText = '视频解码错误，可能是格式不支持';
                break;
            case video.error.MEDIA_ERR_SRC_NOT_SUPPORTED:
                errorText = '视频格式不支持，请检查视频文件';
                break;
        }
        
        const errorMsgEl = errorMessage.querySelector('p');
        if (errorMsgEl) {
            errorMsgEl.textContent = errorText;
        }
    }
    loading.classList.add('hidden');
    errorMessage.classList.remove('hidden');
});

video.addEventListener('waiting', function() {
    // 视频缓冲中
    console.log('视频缓冲中...');
    loading.classList.remove('hidden');
});

video.addEventListener('canplaythrough', function() {
    // 视频可以流畅播放
    console.log('视频可以流畅播放');
    loading.classList.add('hidden');
});

video.addEventListener('playing', function() {
    // 视频播放中，确保声音开启
    if (pendingAutoUnmute) {
        video.muted = false;
        isMuted = false;
        userMutedAudio = false;
        pendingAutoUnmute = false;
        updateAudioButton();
        console.log('视频正在播放，已取消静音');
    }
});

// 交互按钮点击事件
interactionBtn.addEventListener('click', function() {
    continuePlayback();
});



// 重试按钮
retryBtn.addEventListener('click', function() {
    errorMessage.classList.add('hidden');
    loading.classList.remove('hidden');
    video.load();
    currentInteractionIndex = 0;
    isPausedByInteraction = false;
    hasInteracted = false;
    hasShownStartButton = false;
    // 重新显示开始按钮
    setTimeout(function() {
        showStartButtonIfNeeded();
    }, 100);
});

// 显示开始播放按钮（不自动播放）
function showStartButton() {
    if (!video) {
        return;
    }
    
    if (video.readyState === 0) {
        console.log('视频尚未加载完成，提前显示开始按钮');
        video.load();
    }
    
    console.log('显示开始播放按钮');
    loading.classList.add('hidden');
    
    // 显示"点击开启"按钮
    buttonText.textContent = '点击开启';
    buttonContainer.classList.remove('hidden');
    
    // 确保视频暂停在开头
    video.pause();
    video.currentTime = 0;
    
    // 初始化音频状态（静音，等待用户点击后取消）
    video.muted = true;
    isMuted = true;
    userMutedAudio = false;
    pendingAutoUnmute = false;
    updateAudioButton();
    hasShownStartButton = true;
}


// 视频加载完成后显示开始按钮
let hasShownStartButton = false;
function showStartButtonIfNeeded(force = false) {
    if (hasShownStartButton && !force) return;
    if (!video) return;

    const ready = video.readyState >= 1 || force;
    
    if (ready) {
        setTimeout(function() {
            if (video.paused && !isPausedByInteraction) {
                showStartButton();
            }
        }, 50);
    } else {
        // 如果还未就绪，稍后再次尝试
        setTimeout(function() {
            showStartButtonIfNeeded(force);
        }, 200);
    }
}

// 兼容微信 / X5 内核，确保可以在桥准备好后播放
function setupWeChatAutoplayFix() {
    document.addEventListener('WeixinJSBridgeReady', function() {
        if (!video) return;
        console.log('WeixinJSBridgeReady: 预激活视频');
        showStartButtonIfNeeded(true);
        // 通过一次静音播放-暂停，让微信允许后续播放
        const previousMuted = video.muted;
        video.muted = true;
        video.play().then(function() {
            video.pause();
            video.currentTime = 0;
            video.muted = previousMuted;
            updateAudioButton();
        }).catch(function(error) {
            console.log('微信预播放失败:', error);
            video.muted = previousMuted;
        });
    }, false);
}

setupWeChatAutoplayFix();

// 播放失败时的统一处理
function handlePlayError(message, error) {
    console.warn(message, error || '');
    video.pause();
    if (buttonText) {
        buttonText.textContent = message || '请再次点击开启';
    }
    if (buttonContainer) {
        buttonContainer.classList.remove('hidden');
    }
    loading.classList.add('hidden');
}

video.addEventListener('canplay', function() {
    console.log('视频可以播放');
    showStartButtonIfNeeded();
}, { once: true });

video.addEventListener('loadeddata', function() {
    console.log('视频数据加载完成');
    showStartButtonIfNeeded();
});

video.addEventListener('loadedmetadata', function() {
    console.log('视频元数据加载完成');
    showStartButtonIfNeeded();
});

// 如果视频已经可以播放，显示开始按钮
if (video && video.readyState >= 3) {
    showStartButtonIfNeeded();
}

// 页面加载完成后显示开始按钮（确保视频已加载）
window.addEventListener('load', function() {
    console.log('页面加载完成');
    
    // 诊断信息
    console.log('=== 视频诊断信息 ===');
    console.log('用户代理:', navigator.userAgent);
    console.log('视频元素:', video);
    console.log('视频源:', video.src || video.currentSrc);
    console.log('视频格式:', video.canPlayType('video/mp4'));
    console.log('readyState:', video.readyState, '(0=HAVE_NOTHING, 1=HAVE_METADATA, 2=HAVE_CURRENT_DATA, 3=HAVE_FUTURE_DATA, 4=HAVE_ENOUGH_DATA)');
    console.log('networkState:', video.networkState, '(0=NETWORK_EMPTY, 1=NETWORK_IDLE, 2=NETWORK_LOADING, 3=NETWORK_NO_SOURCE)');
    console.log('是否支持autoplay:', !video.paused || video.autoplay);
    console.log('是否支持playsinline:', video.hasAttribute('playsinline'));
    console.log('===================');
    
    // 延迟一点时间确保视频元素完全准备好
    setTimeout(function() {
        if (!hasShownStartButton) {
            showStartButtonIfNeeded();
        }
        // 确保按钮位置正确
        positionAudioButton();
    }, 200);
    
    // 再次兜底：若仍未显示，强制展示"点击开启"按钮
    setTimeout(function() {
        if (!hasShownStartButton) {
            console.warn('视频仍未就绪，强制显示开启按钮');
            console.log('当前状态:', {
                readyState: video.readyState,
                networkState: video.networkState,
                paused: video.paused,
                error: video.error
            });
            showStartButtonIfNeeded(true);
        }
    }, 1500);
});

// 初始化按钮位置
setupAudioButtonPosition();

// 添加全局点击和触摸监听，用于视频结束后的重新播放
document.addEventListener('click', restartVideoOnClick);
document.addEventListener('touchstart', restartVideoOnClick);

// 页面可见性变化处理（从后台切回前台时）
document.addEventListener('visibilitychange', function() {
    if (!document.hidden) {
        // 页面可见时，如果视频暂停且不是因为交互暂停，尝试继续播放
        if (video.paused && !isPausedByInteraction && hasInteracted) {
            video.play().catch(function(error) {
                console.log('恢复播放失败:', error);
            });
        }
    } else {
        // 页面隐藏时暂停视频
        if (!video.paused && !isPausedByInteraction) {
            video.pause();
        }
    }
});

// 防止双击缩放（移动端）
let lastTouchEnd = 0;
document.addEventListener('touchend', function(event) {
    const now = Date.now();
    if (now - lastTouchEnd <= 300) {
        event.preventDefault();
    }
    lastTouchEnd = now;
}, false);

