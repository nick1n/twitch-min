const assert = require('node:assert/strict');

module.exports = async (t, { navigate, evaluate, waitFor, isVisible }) => {
  await t.test('Hide and report captures a reviewable draft and restores native elements', async () => {
    await navigate('tests/fixtures/twitch.html');
    await evaluate(`(() => {
      const attachShadow = Element.prototype.attachShadow;
      Element.prototype.attachShadow = function(options) {
        const shadow = attachShadow.call(this, options);
        if (this.hasAttribute('data-tq-report-picker')) window.picker = shadow;
        return shadow;
      };
      const container = document.createElement('aside');
      container.dataset.aTarget = 'side-nav-bar';
      container.innerHTML = '<section id="luna" data-a-target="luna-shelf" style="display: grid; color: red"><button id="luna-heading">Play on Luna</button><a href="/private-channel"><img alt="Private name"></a><input value="secret draft"></section><section id="recommendations">Recommended</section>';
      document.body.prepend(container);
      window.nativeClicks = 0;
      document.getElementById('luna-heading').onclick = () => nativeClicks++;
    })()`);
    const start = () => evaluate('TwitchMinReport.start()');
    const select = () => evaluate("document.getElementById('luna-heading').click()");
    const control = selector => evaluate(`picker.querySelector(${JSON.stringify(selector)}).click()`);
    assert.equal(await start(), true);
    await evaluate("document.getElementById('luna-heading').dispatchEvent(new PointerEvent('pointermove', { bubbles: true }))");
    assert.equal(await evaluate("picker.querySelector('.outline').hidden"), false);
    await select();
    assert.equal(await isVisible('luna-heading'), false);
    assert.equal(await evaluate('nativeClicks'), 0);
    assert.match(await evaluate("picker.querySelector('textarea').value"),
      /<section data-a-target="luna-shelf">\n<!-- Selected element -->\n<button>/);
    await control('.parent');
    assert.equal(await isVisible('luna'), false);
    assert.equal(await isVisible('recommendations'), true);

    const report = await evaluate(`({
      draft: picker.querySelector('textarea').value,
      url: picker.querySelector('a').href
    })`);
    const url = new URL(report.url);
    assert.equal(url.origin + url.pathname, 'https://github.com/nick1n/twitch-min/issues/new');
    assert.equal(url.searchParams.get('body'), report.draft);
    assert.match(report.draft, /Twitch section: Sidebar/);
    assert.match(report.draft, /Please attach a screenshot/);
    assert.match(report.draft, /<aside data-a-target="side-nav-bar">\n<!-- Selected element -->\n<section data-a-target="luna-shelf">[\s\S]*<img>/);
    assert.doesNotMatch(report.draft, /private-channel|Private name|secret draft|Recommended|id=|style=/);
    await control('.undo');
    assert.equal(await isVisible('luna'), true);
    assert.equal(await evaluate("document.getElementById('luna').style.display"), 'grid');
    await select();
    assert.equal(await evaluate('nativeClicks'), 1);

    await start();
    await select();
    await evaluate('__storagePatch({ enabled: false })');
    assert.equal(await isVisible('luna-heading'), true);
    assert.equal(await evaluate("document.querySelector('[data-tq-report-picker]')"), null);
    await evaluate('__storagePatch({ enabled: true })');
    await start();
    await select();
    await evaluate("window.detached = document.getElementById('luna'); detached.remove()");
    await waitFor("!document.querySelector('[data-tq-report-picker]')");
    assert.equal(await evaluate("detached.firstElementChild.getAttribute('style')"), null);

    await evaluate(`(() => {
      const target = document.createElement('section');
      target.id = 'new-controls';
      target.innerHTML = '<button aria-label="Explore bonus rounds" title="See what is new"></button>' +
        '<div role="button" title="Bonus auswählen"></div><a href="/discover" aria-label="Browse events"></a>' +
        '<span title="Personal note"></span><a href="/sampleuser" title="sampleuser"></a>' +
        '<div class="chat-line__message"><button title="Private chat"></button></div>';
      for (const label of ['Follow someone', '@viewer', 'viewer_88', 'https://example.org', 'contact@example.org',
        'Check example.org', 'Verification code 234567', 'Secret token', 'X'.repeat(81), '<unsafe>']) {
        const button = document.createElement('button');
        button.setAttribute('aria-label', label);
        button.title = label;
        target.append(button);
      }
      document.body.append(target);
    })()`);
    await start();
    await evaluate("document.getElementById('new-controls').click()");
    const generated = await evaluate("picker.querySelector('textarea').value");
    assert.deepEqual(generated.match(/(?:aria-label|title)="[^"]*"/g), [
      'aria-label="Explore bonus rounds"', 'title="See what is new"', 'title="Bonus auswählen"', 'aria-label="Browse events"'
    ]);
    assert.equal(await evaluate("picker.querySelector('textarea').readOnly"), false);
    const edited = 'Reviewed & redacted #1\nNo private details';
    await evaluate(`(() => {
      const field = picker.querySelector('textarea');
      field.value = ${JSON.stringify(edited)};
      field.dispatchEvent(new Event('input', { bubbles: true }));
      window.confirm = () => false;
    })()`);
    await control('.parent');
    await control('.actions button:last-child');
    await start();
    assert.equal(await evaluate("picker.querySelector('textarea').value"), edited);
    assert.equal(new URL(await evaluate("picker.querySelector('a').href")).searchParams.get('body'), edited);
    await evaluate('delete window.confirm');
    await control('.undo');
    assert.equal(await isVisible('new-controls'), true);

    await evaluate(`__storagePatch({chatLeaderboard:false});
      const strip = document.createElement('div');
      strip.innerHTML = '<div><div><div><div><div id="reported-wrapper" class="tw-root--theme-dark"><div><button class="tw-interactable" aria-label="Previous leaderboard set"><div><div class="tw-svg"><svg><path></path></svg></div></div></button></div></div><button aria-label="Expand Gift Sub Level"></button><button aria-label="Next leaderboard set"></button><button aria-label="Follow PrivateName">Private text</button></div></div></div></div>';
      document.querySelector('.chat-room__content').prepend(strip);`);
    await start();
    await evaluate("document.getElementById('reported-wrapper').click()");
    const draft = () => evaluate("picker.querySelector('textarea').value");
    const wrapper = await draft();
    assert.match(wrapper, /class="chat-room__content">[\s\S]*<!-- Selected element -->\n<div class="tw-root--theme-dark">/);
    assert.match(wrapper, /<button class="tw-interactable" aria-label="Previous leaderboard set">/);
    assert.doesNotMatch(wrapper, /additional markup omitted/);
    await control('.parent');
    const stripDraft = await draft();
    assert.match(stripDraft, /aria-label="Expand Gift Sub Level"/);
    assert.match(stripDraft, /aria-label="Next leaderboard set"/);
    assert.doesNotMatch(stripDraft, /PrivateName|Private text/);
    assert.equal(new URL(await evaluate("picker.querySelector('a').href")).searchParams.get('body'), stripDraft);
    await control('.undo');
    await start();
    await evaluate("document.querySelector('#reported-wrapper path').dispatchEvent(new MouseEvent('click', {bubbles:true}))");
    assert.match(await draft(), /aria-label="Previous leaderboard set"[\s\S]*<!-- Selected element -->\n<path>/);
    await control('.undo');

    for (const [containerSelector, section] of [
      ['.top-nav', 'Top nav'],
      ['.chat-room', 'Chat bar'],
      ['#player', 'Main content (video player)'],
      ['body', 'Global']
    ]) {
      await start();
      await evaluate(`{
        const target = document.createElement('span');
        document.querySelector(${JSON.stringify(containerSelector)}).append(target);
        target.click();
        window.reportTarget = target;
      }`);
      const draft = await evaluate("picker.querySelector('textarea').value");
      assert.ok(draft.includes('Twitch section: ' + section));
      if (containerSelector === 'body') assert.match(draft, /<body[^>]*>\n<!-- Selected element -->\n<span>/);
      await control('.undo');
      await evaluate('reportTarget.remove()');
    }
  });
};
