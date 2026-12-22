import {
  fetchSettings,
  getActiveTab,
  requestActiveTabPermission,
  isPPModeEnabled,
} from './lib/utils.js';

if (!globalThis.browser) {
  globalThis.browser = chrome;
}

let IS_CHROME = true;

// Very hacky, but currently works flawlessly
if (typeof browser.runtime.getBrowserInfo === 'function') {
  IS_CHROME = false;
}

const IS_OPTIONS = location.search === '?options';

function setStatus(type) {
  const statusElement = document.querySelector('#status');
  const statusPermissionMessageElement = document.querySelector(
    '#status_permission_message',
  );
  const statusErrorMessageElement = document.querySelector(
    '#status_error_message',
  );
  const statusLoadingMessageElement = document.querySelector(
    '#status_loading_message',
  );

  const statusIcons = statusElement.querySelectorAll('svg');

  const statusErrorIcon = statusIcons[0];
  const statusLoadingIcon = statusIcons[1];
  const statusGoodIcon = statusIcons[2];

  statusLoadingMessageElement.style.display = 'none';
  statusLoadingIcon.style.display = 'none';

  switch (type) {
    case 'no_session': {
      const openKagiLinkElement = document.querySelector('#open_kagi');

      openKagiLinkElement.addEventListener('click', async (event) => {
        event.preventDefault();
        event.stopPropagation();

        const grant = await browser.permissions.request({
          origins: ['https://kagi.com/*'],
        });
        if (grant) {
          browser.tabs.create({
            url: 'https://kagi.com/',
          });
        } else {
          statusPermissionMessageElement.style.display = '';
        }
      });

      statusErrorMessageElement.style.display = '';
      statusErrorIcon.style.display = '';
      statusGoodIcon.style.display = 'none';
      statusElement.setAttribute('title', 'No session found!');
      break;
    }
    case 'manual_token': {
      statusErrorMessageElement.style.display = 'none';
      statusErrorIcon.style.display = 'none';
      statusGoodIcon.style.display = '';
      statusElement.setAttribute('title', 'Token found!');
      break;
    }
    case 'auto_token': {
      statusErrorMessageElement.style.display = 'none';
      statusErrorIcon.style.display = 'none';
      statusGoodIcon.style.display = '';
      statusElement.setAttribute('title', 'Session found!');
      break;
    }
    default:
      break;
  }
}

async function setup() {
  document.body.classList.toggle('options', IS_OPTIONS);
  const privacyConsentDiv = document.querySelector('#privacy_consent_message');
  const privacyConsentButton = document.querySelector(
    '#privacy_consent_button',
  );
  const tokenDiv = document.querySelector('#token');
  const tokenInput = document.querySelector('#token_input');

  tokenInput.addEventListener('focus', (event) => {
    event.target.select();
  });

  tokenInput.addEventListener('click', () =>
    this.value ? this.setSelectionRange(0, this.value.length) : null,
  );

  const apiTokenInput = document.querySelector('#api_token_input');

  apiTokenInput.addEventListener('focus', (event) => {
    event.target.select();
  });

  apiTokenInput.addEventListener('click', () =>
    this.value ? this.setSelectionRange(0, this.value.length) : null,
  );

  const apiEngineSelect = document.querySelector('#engine');
  const advancedToggle = document.querySelector('#advanced');
  const summarizeSection = document.querySelector('#summarize');
  const summarizePageButton = document.querySelector('#summarize_page');
  const apiParamElements = document.querySelectorAll('.api_param');

  apiParamElements.forEach((element) => {
    element.style.display = 'none';
  });

  const saveTokenButton = document.querySelector('#token_save');
  const summaryTypeSelect = document.querySelector('#summary_type');
  const targetLanguageSelect = document.querySelector('#target_language');
  const engineSelect = document.querySelector('#engine');
  const requestPermissionsSection = document.querySelector(
    '#request_permissions',
  );
  const requestPermissionsButton = document.querySelector(
    '#request_permissions_button',
  );
  const saveErrorDiv = document.querySelector('#save_error');
  const summarizeMenuCheckbox = document.querySelector(
    '#summarize_context_menu_enabled',
  );
  const imageSearchMenuCheckbox = document.querySelector(
    '#image_search_context_menu_enabled',
  );
  const ppBlockedNotice = document.querySelector('#pp_blocked_notice');

  privacyConsentButton.addEventListener('click', async () => {
    try {
      await browser.runtime.sendMessage({
        type: 'save_token',
        privacy_consent: true,
      });
    } catch (error) {
      console.error(error);

      showSavingError();
    }
  });

  saveTokenButton.addEventListener('click', async () => {
    let token = tokenInput.value;

    if (token.startsWith('https://kagi.com')) {
      const url = new URL(token);
      token = url.searchParams.get('token');

      if (token) tokenInput.value = token;
    }

    const api_token = apiTokenInput.value;

    const api_engine = apiEngineSelect.value;

    const summary_type = summaryTypeSelect.value;

    const target_language = targetLanguageSelect.value;

    saveTokenButton.innerText = 'Saving...';

    try {
      await browser.runtime.sendMessage({
        type: 'save_token',
        token,
        api_token,
        api_engine,
        summary_type,
        target_language,
        summarize_context_menu_enabled: summarizeMenuCheckbox.checked,
        image_search_context_menu_enabled: imageSearchMenuCheckbox.checked,
      });
    } catch (error) {
      console.error(error);

      showSavingError();
    }
  });

  async function toggleAdvancedDisplay(forceState) {
    const icons = advancedToggle.querySelectorAll('svg');
    const showSettingsIcon = icons[0];
    const closeSettingsIcon = icons[1];

    if (
      forceState === 'close' ||
      (!forceState && tokenDiv.style.display === '')
    ) {
      showSettingsIcon.style.display = '';
      closeSettingsIcon.style.display = 'none';
      tokenDiv.style.display = 'none';
      if (tokenInput.value) {
        const hasPermissions = await browser.permissions.contains({
          permissions: ['activeTab'],
        });

        if (!hasPermissions) {
          summarizeSection.style.display = 'none';
          requestPermissionsSection.style.display = '';
        } else {
          summarizeSection.style.display = '';
          requestPermissionsSection.style.display = 'none';
        }
      }
      advancedToggle.setAttribute('title', 'Advanced settings');
    } else {
      showSettingsIcon.style.display = 'none';
      closeSettingsIcon.style.display = '';
      tokenDiv.style.display = '';
      summarizeSection.style.display = 'none';
      requestPermissionsSection.style.display = 'none';
      advancedToggle.setAttribute('title', 'Close advanced settings');
    }
  }
  advancedToggle.addEventListener('click', () => toggleAdvancedDisplay());

  async function handleSummarizePageButtonClick(event) {
    event.preventDefault();
    event.stopPropagation();

    const tab = await getActiveTab();

    if (!tab) {
      console.error('No tab/url found.');
      return;
    }

    const { url } = tab;

    const searchParams = {
      url,
      summary_type: summaryTypeSelect.value,
      target_language: targetLanguageSelect.value,
      token: tokenInput.value,
      api_token: apiTokenInput.value,
      api_engine: engineSelect.value,
    };

    const urlSearchParams = new URLSearchParams({ ...searchParams });

    await browser.windows.create({
      url: `${browser.runtime.getURL(
        'src/summarize_result.html',
      )}?${urlSearchParams.toString()}`,
      focused: true,
      width: 600,
      height: 500,
      type: 'popup',
    });

    // Save new summary_type preferences
    await browser.runtime.sendMessage({
      type: 'save_token',
      token: searchParams.token,
      api_token: searchParams.api_token,
      api_engine: searchParams.api_engine,
      summary_type: searchParams.summary_type,
      target_language: searchParams.target_language,
    });

    // Give the browser time to save the info before closing the window (when await isn't respected)
    setTimeout(() => window.close(), 100);
  }

  summarizePageButton.addEventListener('click', handleSummarizePageButtonClick);

  async function handleRequestPermissionsButtonClick(event) {
    event.preventDefault();
    event.stopPropagation();

    const permissionGranted = await requestActiveTabPermission();

    if (!permissionGranted) {
      alert(
        "You can't summarize without allowing access to the currently active tab.",
      );
    }

    window.close();
  }

  const platformInfo = await browser.runtime.getPlatformInfo();
  const browserInfo =
    typeof browser.runtime.getBrowserInfo === 'function' &&
    (await browser.runtime.getBrowserInfo());

  // Note, _hoping_ by 119 this works, but there's no guarantee.
  if (
    platformInfo.os === 'android' &&
    browserInfo?.version &&
    Number.parseInt(browserInfo.version, 10) <= 118
  ) {
    requestPermissionsButton.addEventListener('click', () => {
      alert('Cannot request activeTab permission on Android yet.');
    });
  } else {
    requestPermissionsButton.addEventListener(
      'click',
      handleRequestPermissionsButtonClick,
    );
  }

  async function handleGetData({
    token,
    api_token,
    sync_existing,
    api_engine,
    summary_type,
    target_language,
    privacy_consent,
    summarize_context_menu_enabled,
    image_search_context_menu_enabled,
  } = {}) {
    summarizeMenuCheckbox.checked = summarize_context_menu_enabled;
    ppBlockedNotice.style.display = (await isPPModeEnabled()) ? '' : 'none';
    imageSearchMenuCheckbox.checked = image_search_context_menu_enabled;
    privacyConsentDiv.style.display =
      privacy_consent || IS_CHROME ? 'none' : '';
    if (IS_OPTIONS && (privacy_consent || IS_CHROME)) {
      toggleAdvancedDisplay('open');
    }

    if ((privacy_consent || IS_CHROME) && token) {
      tokenInput.value = token;

      if (api_token) {
        apiTokenInput.value = api_token;
      }

      if (tokenDiv.style.display === 'none') {
        const hasPermissions = await browser.permissions.contains({
          permissions: ['activeTab'],
        });

        if (!hasPermissions) {
          summarizeSection.style.display = 'none';
          requestPermissionsSection.style.display = '';
        } else {
          summarizeSection.style.display = '';
          requestPermissionsSection.style.display = 'none';
        }
      }

      if (sync_existing) {
        setStatus('auto_token');
      } else {
        setStatus('manual_token');
      }

      if (api_token) {
        apiParamElements.forEach((element) => {
          element.style.display = '';
        });
      }

      if (api_engine) {
        apiEngineSelect.value = api_engine;
      }

      if (summary_type) {
        summaryTypeSelect.value = summary_type;
      }

      if (target_language) {
        targetLanguageSelect.value = target_language;
      }

      const hasIncognitoAccess =
        await browser.extension.isAllowedIncognitoAccess();

      if (!hasIncognitoAccess) {
        const incognitoSection = document.querySelector('#incognito');
        incognitoSection.style.display = '';

        const firefoxExtensionSection = document.querySelector('#firefox_ext');
        const chromeExtensionSection = document.querySelector('#chrome_ext');

        if (!IS_CHROME) {
          firefoxExtensionSection.style.display = '';
          chromeExtensionSection.style.display = 'none';
        } else {
          firefoxExtensionSection.style.display = 'none';
          chromeExtensionSection.style.display = '';
        }

        // NOTE: slight little hack to make the chrome://extensions link not be blocked.
        if (IS_CHROME) {
          const chromeLinkElement = document.querySelector('#chrome_link');
          if (chromeLinkElement) {
            chromeLinkElement.addEventListener('click', async () => {
              await browser.runtime.sendMessage({ type: 'open_extension' });
            });
          }
        }
      }
    } else if (!privacy_consent && !IS_CHROME) {
      setStatus('');
      tokenDiv.style.display = 'none';
      advancedToggle.style.display = 'none';
      saveErrorDiv.style.display = 'none';
      toggleAdvancedDisplay('close');
    } else {
      advancedToggle.style.display = '';
      setStatus('no_session');
    }
  }

  const fetchedSettings = await fetchSettings();
  await handleGetData(fetchedSettings);

  let savingButtonTextTimeout = undefined;

  function showSavingError() {
    saveTokenButton.innerText = 'Error saving!';

    if (savingButtonTextTimeout) {
      clearTimeout(savingButtonTextTimeout);
    }

    savingButtonTextTimeout = setTimeout(() => {
      saveTokenButton.innerText = 'Save settings';
    }, 2000);

    if (!IS_CHROME) {
      const incognitoNameSpan = saveErrorDiv.querySelector('span');
      if (incognitoNameSpan) {
        incognitoNameSpan.innerText = 'Run in Private Windows';
      }
    }

    saveErrorDiv.style.display = '';
  }

  browser.runtime.onMessage.addListener(async (data) => {
    if (data.type === 'synced') {
      setStatus('manual_token');
      saveTokenButton.innerText = 'Saved!';
      saveErrorDiv.style.display = 'none';
      advancedToggle.style.display = '';

      const newlyFetchedSettings = await fetchSettings();
      await handleGetData(newlyFetchedSettings);

      if (savingButtonTextTimeout) {
        clearTimeout(savingButtonTextTimeout);
      }

      savingButtonTextTimeout = setTimeout(() => {
        saveTokenButton.innerText = 'Save settings';
      }, 2000);

      if (tokenDiv.style.display === 'none') {
        if (data.token) {
          const hasPermissions = await browser.permissions.contains({
            permissions: ['activeTab'],
          });

          if (!hasPermissions) {
            summarizeSection.style.display = 'none';
            requestPermissionsSection.style.display = '';
          } else {
            summarizeSection.style.display = '';
            requestPermissionsSection.style.display = 'none';
          }
        } else {
          summarizeSection.style.display = 'none';
          requestPermissionsSection.style.display = 'none';
        }
      }

      if (data.api_token) {
        apiParamElements.forEach((element) => {
          element.style.display = '';
        });
      } else {
        apiParamElements.forEach((element) => {
          element.style.display = 'none';
        });
      }
    } else if (data.type === 'reset') {
      setStatus('no_session');
      tokenDiv.style.display = 'none';
      advancedToggle.style.display = '';
      saveErrorDiv.style.display = 'none';
      toggleAdvancedDisplay(IS_OPTIONS ? 'open' : 'close');
    } else if (data.type === 'save-error') {
      showSavingError();
    }
  });
}

document.addEventListener('DOMContentLoaded', setup);
