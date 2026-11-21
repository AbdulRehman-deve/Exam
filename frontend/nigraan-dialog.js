/**
 * Nigraan Portal - Screen-Centered In-Window Dialog System
 * Replaces native browser alert() and confirm() with an elegant frosted-glass modal.
 */
(function (root) {
  'use strict';

  var dialogQueue = [];
  var isDialogActive = false;
  var currentResolve = null;
  var keydownHandler = null;

  function ensureDialogDOM() {
    var existing = document.getElementById('nigraanDialogBackdrop');
    if (existing) {
      return existing;
    }

    var backdrop = document.createElement('div');
    backdrop.id = 'nigraanDialogBackdrop';
    backdrop.className = 'nigraan-dialog-backdrop';
    backdrop.setAttribute('data-active', 'false');
    backdrop.style.setProperty('display', 'none', 'important');

    backdrop.innerHTML = [
      '<div class="nigraan-dialog-card" role="dialog" aria-modal="true" aria-labelledby="nigraanDialogTitle">',
      '  <div class="nigraan-dialog-header">',
      '    <div id="nigraanDialogIcon" class="nigraan-dialog-icon-badge">🔔</div>',
      '    <div class="nigraan-dialog-title-wrap">',
      '      <h3 id="nigraanDialogTitle" class="nigraan-dialog-title">Notice</h3>',
      '      <div id="nigraanDialogSubtitle" class="nigraan-dialog-subtitle">Nigraan Examination System</div>',
      '    </div>',
      '  </div>',
      '  <div id="nigraanDialogBody" class="nigraan-dialog-body"></div>',
      '  <div class="nigraan-dialog-actions">',
      '    <button id="nigraanDialogBtnCancel" type="button" class="nigraan-dialog-btn-cancel">Cancel</button>',
      '    <button id="nigraanDialogBtnOk" type="button" class="nigraan-dialog-btn-ok">OK</button>',
      '  </div>',
      '</div>'
    ].join('\n');

    if (document.body) {
      document.body.appendChild(backdrop);
    } else {
      document.addEventListener('DOMContentLoaded', function () {
        document.body.appendChild(backdrop);
      });
    }

    return backdrop;
  }

  function detectAlertMeta(message) {
    var text = String(message || '').toLowerCase();
    if (text.indexOf('error') !== -1 || text.indexOf('fail') !== -1 || text.indexOf('wrong') !== -1 || text.indexOf('invalid') !== -1) {
      return { title: 'Attention Required', icon: '⚠️' };
    }
    if (text.indexOf('success') !== -1 || text.indexOf('saved') !== -1 || text.indexOf('registered') !== -1 || text.indexOf('created') !== -1) {
      return { title: 'Success', icon: '✅' };
    }
    if (text.indexOf('session') !== -1 || text.indexOf('logout') !== -1 || text.indexOf('end') !== -1) {
      return { title: 'Session Notice', icon: '🚪' };
    }
    if (text.indexOf('lock') !== -1 || text.indexOf('freeze') !== -1) {
      return { title: 'Session Security', icon: '🔐' };
    }
    if (text.indexOf('timer') !== -1 || text.indexOf('time') !== -1 || text.indexOf('duration') !== -1) {
      return { title: 'Time Alert', icon: '⏱️' };
    }
    return { title: 'Notice', icon: '🔔' };
  }

  function detectConfirmMeta(message) {
    var text = String(message || '').toLowerCase();
    if (text.indexOf('logout') !== -1 || text.indexOf('end your candidate session') !== -1 || text.indexOf('sign out') !== -1) {
      return { title: 'End Session', okText: 'Sign Out', cancelText: 'Cancel', icon: '🚪' };
    }
    if (text.indexOf('delete') !== -1 || text.indexOf('remove') !== -1 || text.indexOf('clear') !== -1) {
      return { title: 'Confirm Deletion', okText: 'Delete', cancelText: 'Cancel', icon: '🗑️' };
    }
    if (text.indexOf('submit') !== -1 || text.indexOf('finalize') !== -1) {
      return { title: 'Finalize & Submit', okText: 'Submit Now', cancelText: 'Review Paper', icon: '📝' };
    }
    if (text.indexOf('freeze') !== -1 || text.indexOf('pause') !== -1) {
      return { title: 'Freeze Timer', okText: 'Freeze Session', cancelText: 'Cancel', icon: '⏸️' };
    }
    if (text.indexOf('release') !== -1 || text.indexOf('unlock') !== -1) {
      return { title: 'Release Session Lock', okText: 'Release Lock', cancelText: 'Keep Locked', icon: '🔓' };
    }
    return { title: 'Confirmation Required', okText: 'Confirm', cancelText: 'Cancel', icon: '❓' };
  }

  function processQueue() {
    if (isDialogActive || dialogQueue.length === 0) return;

    var item = dialogQueue.shift();
    isDialogActive = true;

    var backdrop = ensureDialogDOM();
    if (!backdrop || !document.body || !document.body.contains(backdrop)) {
      if (document.body && backdrop && !document.body.contains(backdrop)) {
        document.body.appendChild(backdrop);
      }
      if (!backdrop) {
        dialogQueue.unshift(item);
        isDialogActive = false;
        setTimeout(processQueue, 50);
        return;
      }
    }

    var titleEl = document.getElementById('nigraanDialogTitle');
    var iconEl = document.getElementById('nigraanDialogIcon');
    var bodyEl = document.getElementById('nigraanDialogBody');
    var btnOk = document.getElementById('nigraanDialogBtnOk');
    var btnCancel = document.getElementById('nigraanDialogBtnCancel');

    if (titleEl) titleEl.textContent = item.title;
    if (iconEl) iconEl.textContent = item.icon;
    if (bodyEl) bodyEl.textContent = item.message;
    if (btnOk) {
      btnOk.textContent = item.okText;
      btnOk.style.setProperty('display', '', '');
    }

    if (btnCancel) {
      if (item.type === 'confirm') {
        btnCancel.textContent = item.cancelText;
        btnCancel.style.setProperty('display', '', '');
      } else {
        btnCancel.style.setProperty('display', 'none', 'important');
      }
    }

    backdrop.setAttribute('data-active', 'true');
    backdrop.classList.add('active');
    backdrop.style.setProperty('display', 'flex', 'important');

    var isResolved = false;

    function closeWith(val) {
      if (isResolved) return;
      isResolved = true;
      isDialogActive = false;

      cleanup();

      backdrop.setAttribute('data-active', 'false');
      backdrop.classList.remove('active');
      backdrop.style.setProperty('display', 'none', 'important');

      if (typeof item.resolve === 'function') {
        try {
          item.resolve(val);
        } catch (err) {
          console.error('Error resolving dialog promise:', err);
        }
      }
      setTimeout(processQueue, 30);
    }

    function onOkClick(e) {
      if (e) {
        if (typeof e.preventDefault === 'function') e.preventDefault();
        if (typeof e.stopPropagation === 'function') e.stopPropagation();
      }
      closeWith(true);
    }

    function onCancelClick(e) {
      if (e) {
        if (typeof e.preventDefault === 'function') e.preventDefault();
        if (typeof e.stopPropagation === 'function') e.stopPropagation();
      }
      closeWith(false);
    }

    function onBackdropClick(e) {
      if (e.target === backdrop) {
        closeWith(item.type === 'confirm' ? false : true);
      }
    }

    function onKeydown(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeWith(item.type === 'confirm' ? false : true);
      } else if (e.key === 'Enter') {
        if (document.activeElement === btnCancel) {
          e.preventDefault();
          closeWith(false);
        } else {
          e.preventDefault();
          closeWith(true);
        }
      }
    }

    function cleanup() {
      if (btnOk) {
        btnOk.onclick = null;
        btnOk.removeEventListener('click', onOkClick, true);
        btnOk.removeEventListener('pointerup', onOkClick, true);
      }
      if (btnCancel) {
        btnCancel.onclick = null;
        btnCancel.removeEventListener('click', onCancelClick, true);
        btnCancel.removeEventListener('pointerup', onCancelClick, true);
      }
      if (backdrop) backdrop.removeEventListener('click', onBackdropClick);
      document.removeEventListener('keydown', onKeydown);
    }

    if (btnOk) {
      btnOk.onclick = onOkClick;
      btnOk.addEventListener('click', onOkClick, true);
      btnOk.addEventListener('pointerup', onOkClick, true);
    }
    if (btnCancel) {
      btnCancel.onclick = onCancelClick;
      btnCancel.addEventListener('click', onCancelClick, true);
      btnCancel.addEventListener('pointerup', onCancelClick, true);
    }
    backdrop.addEventListener('click', onBackdropClick);
    document.addEventListener('keydown', onKeydown);

    // Auto-focus OK button
    setTimeout(function () {
      if (btnOk) btnOk.focus();
    }, 40);
  }

  function nigraanAlert(message, title, icon, okText) {
    return new Promise(function (resolve) {
      var detected = detectAlertMeta(message);
      dialogQueue.push({
        type: 'alert',
        message: String(message !== undefined && message !== null ? message : ''),
        title: title || detected.title,
        icon: icon || detected.icon,
        okText: okText || 'OK',
        resolve: resolve
      });
      processQueue();
    });
  }

  function nigraanConfirm(message, title, okText, cancelText, icon) {
    return new Promise(function (resolve) {
      var detected = detectConfirmMeta(message);
      dialogQueue.push({
        type: 'confirm',
        message: String(message !== undefined && message !== null ? message : ''),
        title: title || detected.title,
        okText: okText || detected.okText,
        cancelText: cancelText || detected.cancelText,
        icon: icon || detected.icon,
        resolve: resolve
      });
      processQueue();
    });
  }

  // Expose to window
  root.nigraanAlert = nigraanAlert;
  root.nigraanConfirm = nigraanConfirm;

  // Intercept native alert() so all alerts render in our custom modal
  root.alert = function (msg) {
    return nigraanAlert(msg);
  };

  // Safe fallback for confirm() if called synchronously without await
  root.confirm = function (msg) {
    console.warn('Native window.confirm intercepted - returning Promise from nigraanConfirm');
    return nigraanConfirm(msg);
  };

})(typeof window !== 'undefined' ? window : this);
