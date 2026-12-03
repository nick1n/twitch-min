const assert = require('node:assert/strict');

module.exports = async (t, { navigate, evaluate, isVisible, waitFor, send }) => {
    await t.test('For You and pagination stay hidden when one native list stalls', async () => {
      await navigate('tests/fixtures/sidebar-more.html');
      await waitFor(`__moreClicks.length === 2`);
      await evaluate(`__finishMore('recommended')`);
      assert.equal(await evaluate(`document.querySelector('#sidebar-shell').hasAttribute('data-tq-sidebar-ready')`), false);
      for (const id of ['sidebar-for-you', 'followed-more', 'recommended-more']) {
        assert.equal(await isVisible(id), false, `${id} does not wait for another section's pagination`);
      }
      assert.equal(await evaluate(`document.querySelector('#recommended .side-nav-show-more-toggle__button').getBoundingClientRect().height`), 0, 'hidden native pagination leaves no wrapper gap');
      assert.equal(await evaluate(`document.querySelector('[data-tq-sidebar-expanding]')`), null, 'temporary pagination access is released');
      await evaluate(`__storagePatch({sidebarSections:false})`);
      for (const id of ['sidebar-for-you', 'followed-more', 'recommended-more']) assert.equal(await isVisible(id), true, `${id} restores with its setting off`);
      await evaluate(`__storagePatch({sidebarSections:true,enabled:false})`);
      for (const id of ['sidebar-for-you', 'followed-more', 'recommended-more']) assert.equal(await isVisible(id), true, `${id} restores on master pause`);
      await evaluate(`__storagePatch({enabled:true});history.pushState({},'', '?pending-sidebar');__mountMore('later', {disabled:true})`);
      assert.equal(await isVisible('sidebar-for-you'), false);
      assert.equal(await isVisible('later-more'), false, 'later disabled pagination is hidden too');
      await evaluate(`document.querySelector('#later-more').setAttribute('aria-disabled','false')`);
      await waitFor(`__morePending.has('later')`);
      assert.equal(await isVisible('later-more'), false, 'native expansion still runs behind the hidden link');
      await evaluate(`__storagePatch({enabled:false})`);
      assert.equal(await isVisible('later-more'), true);
    });

    await t.test('streak promos hide while pagination stalls and restore with preferences', async () => {
      await navigate('tests/fixtures/sidebar-more.html');
      await waitFor(`__moreClicks.length === 2`);
      const mount = `document.querySelector('#sidebar-shell').insertAdjacentHTML('beforeend', '<div id="pending-streak" role="group" aria-label="Watch Streaks at risk"><a class="saveYourStreakSideNavRow--fixture" href="/videos/123" aria-label="Save your Streak, streak of 2 streams on Example"><p title="Save your Streak">Save your Streak</p></a></div>')`;
      await evaluate(mount);
      assert.equal(await evaluate(`document.querySelector('#sidebar-shell').hasAttribute('data-tq-sidebar-ready')`), false);
      assert.equal(await isVisible('pending-streak'), false, 'late promo hides without waiting for pagination');
      assert.equal(await isVisible('followed-offline'), true, 'channel filtering still waits for native expansion');
      await evaluate(`__storagePatch({sidebarSections:false})`);
      assert.equal(await isVisible('pending-streak'), true);
      await evaluate(`__storagePatch({sidebarSections:true,enabled:false})`);
      assert.equal(await isVisible('pending-streak'), true);
      await evaluate(`__storagePatch({enabled:true})`);
      assert.equal(await isVisible('pending-streak'), false);
      await evaluate(`history.pushState({}, '', '?later-streak');document.querySelector('#pending-streak').remove();${mount}`);
      assert.equal(await isVisible('pending-streak'), false, 'replacement promo hides after navigation');
    });

    await t.test('native sidebar Collapse stays visible and respects mouse and keyboard toggles', async () => {
      await navigate('tests/fixtures/twitch.html');
      await waitFor(`document.querySelector('#sidebar-shell').hasAttribute('data-tq-sidebar-ready')`);
      assert.equal(await isVisible('sidebar-arrow'), true);
      assert.equal(await evaluate(`document.querySelector('#sidebar-arrow').getAttribute('aria-label')`), 'Collapse Side Nav');
      await evaluate(`document.querySelector('#sidebar-arrow').click()`);
      await waitFor(`document.querySelector('#sidebar-shell').classList.contains('side-nav--collapsed')`);
      await evaluate(`const scroller=document.querySelector('.side-nav__scrollable_content');scroller.style.overflowY='auto';scroller.insertAdjacentHTML('beforeend','<div style="height:1500px"></div>');scroller.scrollTop=80`);
      assert.equal(await evaluate(`getComputedStyle(document.querySelector('.side-nav__scrollable_content')).scrollbarWidth`), 'none', 'collapsed sidebar hides its scrollbar without the readiness marker');
      assert.equal(await evaluate(`getComputedStyle(document.querySelector('.side-nav__scrollable_content'),'::-webkit-scrollbar').display`), 'none');
      assert.ok(await evaluate(`document.querySelector('.side-nav__scrollable_content').scrollTop`) > 0, 'collapsed sidebar still scrolls');
      await evaluate(`__storagePatch({sidebarLabels:false})`);
      assert.notEqual(await evaluate(`getComputedStyle(document.querySelector('.side-nav__scrollable_content')).scrollbarWidth`), 'none', 'disabling compact sidebar restores the native scrollbar');
      await evaluate(`document.querySelector('#sidebar-game p').textContent='Updated game';__storagePatch({topNavigation:false,sidebarLabels:false});__storagePatch({sidebarLabels:true});history.pushState({},'', '?collapsed-navigation')`);
      assert.equal(await evaluate(`getComputedStyle(document.querySelector('.side-nav__scrollable_content')).scrollbarWidth`), 'none', 'reenabling compaction hides the scrollbar while staying collapsed');
      assert.equal(await evaluate('__nativeSidebarClicks'), 1, 'ordinary updates and settings never undo a deliberate collapse');
      assert.equal(await evaluate(`document.querySelector('#sidebar-shell').hasAttribute('data-tq-sidebar-ready')`), false);
      assert.equal(await evaluate(`document.querySelector('#sidebar-shell').getBoundingClientRect().width`), 50, 'collapsed width stays native');
      assert.equal(await isVisible('sidebar-arrow'), true, 'native Expand remains available');
      await evaluate(`document.querySelector('#sidebar-arrow').focus()`);
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
      await waitFor(`document.querySelector('#sidebar-shell').hasAttribute('data-tq-sidebar-ready')`);
      assert.equal(await evaluate('__nativeSidebarClicks'), 2, 'native keyboard activation expands once');
      assert.equal(await evaluate(`document.querySelector('#sidebar-shell').getBoundingClientRect().width`), 144);
      await evaluate(`document.querySelector('#sidebar-arrow').click();__storagePatch({enabled:false})`);
      await waitFor(`document.querySelector('#sidebar-shell').classList.contains('side-nav--collapsed')`);
      assert.equal(await isVisible('sidebar-arrow'), true, 'pause during a native collapse keeps the control usable');
      assert.notEqual(await evaluate(`getComputedStyle(document.querySelector('.side-nav__scrollable_content')).scrollbarWidth`), 'none', 'master pause restores the native scrollbar');
      await evaluate(`document.querySelector('#sidebar-arrow').click()`);
      await waitFor(`document.querySelector('#sidebar-shell').classList.contains('side-nav--expanded')`);
      assert.equal(await evaluate('__nativeSidebarClicks'), 4, 'paused controls retain their native handler');
      await evaluate(`__storagePatch({enabled:true})`);
      await waitFor(`document.querySelector('#sidebar-shell').hasAttribute('data-tq-sidebar-ready')`);
      assert.equal(await isVisible('sidebar-arrow'), true);
    });

    await t.test('compact styling resumes when Twitch replaces the sidebar arrow during expansion', async () => {
      await navigate('tests/fixtures/twitch.html');
      await waitFor(`document.querySelector('#sidebar-shell').hasAttribute('data-tq-sidebar-ready')`);
      await evaluate(`document.querySelector('#sidebar-arrow').click()`);
      await waitFor(`document.querySelector('#sidebar-shell').classList.contains('side-nav--collapsed')`);
      await evaluate(`const arrow = document.querySelector('#sidebar-arrow');
        arrow.click();
        arrow.replaceWith(arrow.cloneNode(true));
        __mountNativeSidebar(document.querySelector('#sidebar-shell'));`);
      await waitFor(`document.querySelector('#sidebar-shell').classList.contains('side-nav--expanded')`);
      assert.equal(await evaluate(`document.querySelector('#sidebar-shell').hasAttribute('data-tq-sidebar-compact')`), true);
      assert.equal(await evaluate('__nativeSidebarClicks'), 2, 'each manual toggle reaches the native handler once');
    });

    await t.test('manual sidebar toggles retain initially collapsed restoration and remount behavior', async () => {
      await navigate('tests/fixtures/twitch.html', 'window.__initialSidebarCollapsed=true;');
      await waitFor(`document.querySelector('#sidebar-shell').hasAttribute('data-tq-sidebar-ready')`);
      await evaluate(`document.querySelector('#sidebar-arrow').click()`);
      await waitFor(`document.querySelector('#sidebar-shell').classList.contains('side-nav--collapsed')`);
      await evaluate(`document.querySelector('#sidebar-arrow').click()`);
      await waitFor(`document.querySelector('#sidebar-shell').hasAttribute('data-tq-sidebar-ready')`);
      await evaluate(`__storagePatch({sidebarSections:false,sidebarLabels:false})`);
      await waitFor(`document.querySelector('#sidebar-shell').classList.contains('side-nav--collapsed')`);
      assert.equal(await evaluate('__nativeSidebarClicks'), 4, 'disabling sidebar features restores the original collapsed state');
      await evaluate(`__storagePatch({enabled:false});window.oldSide=document.querySelector('#sidebar-shell');const replacement=oldSide.cloneNode(true);oldSide.replaceWith(replacement);__mountNativeSidebar(replacement);__storagePatch({sidebarSections:true,sidebarLabels:true,enabled:true})`);
      await waitFor(`document.querySelector('#sidebar-shell').hasAttribute('data-tq-sidebar-ready')`);
      await evaluate(`document.querySelector('#sidebar-arrow').click()`);
      await waitFor(`document.querySelector('#sidebar-shell').classList.contains('side-nav--collapsed')`);
      assert.equal(await isVisible('sidebar-arrow'), true, 'a remounted sidebar keeps working Collapse/Expand');
      assert.equal(await evaluate(`getComputedStyle(document.querySelector('.side-nav__scrollable_content')).scrollbarWidth`), 'none', 'collapsed scrollbar hiding covers navigation and remounts');
      await evaluate(`__storagePatch({enabled:false})`);
      assert.equal(await evaluate(`oldSide.querySelector('[data-tq-sidebar-ready]')`), null);
    });

    await t.test('Show more finishes every native list page before sidebar filtering while headings stay styled', async () => {
      await navigate('tests/fixtures/sidebar-more.html', 'window.__initialSidebarCollapsed=true;');
      await waitFor(`__moreClicks.length === 2`);
      assert.equal(await evaluate(`__nativeSidebarClicks`), 1, 'expand a collapsed sidebar before finding its lists');
      assert.equal(await isVisible('followed-offline'), true, 'native offline rows remain during loading');
      assert.equal(await evaluate(`document.querySelector('#sidebar-shell').getBoundingClientRect().width`), 144);
      await evaluate(`document.querySelector('#followed-live .side-nav-card__metadata').textContent='Updated game';__storagePatch({topNavigation:false})`);
      assert.equal(await evaluate(`__moreClicks.length`), 2, 'unrelated edits and settings do not double-click pending controls');
      await evaluate(`__finishMore('followed')`);
      await waitFor(`__moreClicks.length === 3`);
      assert.equal(await isVisible('followed-loaded-1'), true, 'native handler reveals later live channels');
      assert.equal(await isVisible('followed-loaded-offline-1'), true, 'pagination finishes before filtering new offline channels');
      await evaluate(`__finishMore('followed');__finishMore('recommended')`);
      await waitFor(`document.querySelector('#sidebar-shell').hasAttribute('data-tq-sidebar-ready')`);
      assert.deepEqual(await evaluate(`__moreClicks`), ['followed','recommended','followed'].map(id => ({ id, offline: true, title: false, heading: JSON.stringify(id === 'followed' ? 'Followed' : 'Recommended'), visible: true, ready: false })));
      for (const id of ['followed-offline','followed-loaded-offline-1','followed-loaded-offline-2','recommended-loaded-offline-1','followed-more','recommended-more']) {
        assert.equal(await isVisible(id), false, `${id} hides only after list expansion`);
      }
      for (const id of ['followed-loaded-1','followed-loaded-2','recommended-loaded-1','outside-more']) assert.equal(await isVisible(id), true);
      assert.equal(await evaluate(`getComputedStyle(document.querySelector('#followed header'),'::before').content`), '"Followed"');
      assert.equal(await evaluate(`document.querySelector('#sidebar-shell').getBoundingClientRect().width`), 144);
      await evaluate(`__storagePatch({enabled:false})`);
      await waitFor(`document.querySelector('#sidebar-shell').classList.contains('side-nav--collapsed')`);
      assert.equal(await evaluate(`document.querySelector('[data-tq-sidebar-ready], [data-tq-section], [data-tq-section-title]')`), null, 'pause releases layout markers');
      await evaluate(`document.querySelector('#followed-more').click()`);
      assert.equal(await evaluate(`__lessClicks`), 1, 'native Show less handler remains usable on pause');
      await evaluate(`__storagePatch({enabled:true})`);
      await waitFor(`__moreClicks.length === 4`);
    });

    await t.test('sidebar pagination advances when a new page replaces rows without growing the list', async () => {
      await navigate('tests/fixtures/sidebar-more.html', '__stored.sidebarSections=false; __stored.sidebarLabels=false;');
      await evaluate(`const extra = document.querySelector('#followed-live').cloneNode(true);
        extra.id = 'followed-extra';
        document.querySelector('#followed-live').after(extra);
        __storagePatch({sidebarSections:true});`);
      await waitFor(`__moreClicks.length === 2`);
      await evaluate(`document.querySelector('#followed-live').remove();
        document.querySelector('#followed-extra').remove();`);
      assert.equal(await evaluate(`__moreClicks.length`), 2, 'removals alone do not retry a pending click');
      await evaluate(`__finishMore('followed')`);
      assert.equal(await evaluate(`__moreClicks.filter(click => click.id === 'followed').length`), 2);
      await evaluate(`__finishMore('followed'); __finishMore('recommended')`);
      assert.equal(await isVisible('followed-loaded-offline-2'), false);
    });

    await t.test('sidebar pagination resumes after native Show less while both sidebar options are off', async () => {
      await navigate('tests/fixtures/sidebar-more.html');
      await waitFor(`__moreClicks.length === 2`);
      await evaluate(`__storagePatch({sidebarSections:false,sidebarLabels:false})`);
      await evaluate(`__finishMore('recommended')`);
      assert.equal(await isVisible('recommended-more'), true);
      await evaluate(`document.querySelector('#recommended-more').click()`);
      assert.equal(await evaluate('__lessClicks'), 1);
      await evaluate(`__storagePatch({sidebarSections:true})`);
      assert.deepEqual(await evaluate(`__moreClicks.map(({id}) => id)`), ['followed', 'recommended', 'recommended']);
      await evaluate(`__finishMore('recommended'); __finishMore('followed')`);
      await waitFor(`__morePending.has('followed')`);
      await evaluate(`__finishMore('followed')`);
      assert.equal(await isVisible('recommended-offline'), false);
    });

    await t.test('late list controls, disabled links and sidebar replacements expand before restyling', async () => {
      await navigate('tests/fixtures/sidebar-more.html');
      await evaluate(`__finishMore('followed');__finishMore('recommended')`);
      await waitFor(`__moreClicks.length === 3`);
      await evaluate(`__finishMore('followed')`);
      await waitFor(`document.querySelector('[data-tq-sidebar-ready]') !== null`);
      await evaluate(`history.pushState({},'', '?another-channel');__mountMore('late', {link:true,disabled:true})`);
      assert.equal(await isVisible('late-offline'), true, 'a disabled native expansion keeps the sidebar usable');
      assert.equal(await evaluate(`__moreClicks.length`), 3);
      await evaluate(`document.querySelector('#late-more').setAttribute('aria-disabled','false')`);
      await waitFor(`__moreClicks.length === 4`);
      assert.deepEqual(await evaluate(`__moreClicks[3]`), { id: 'late', offline: true, title: false, heading: '"Recommended"', visible: true, ready: false });
      await evaluate(`__finishMore('late')`);
      await waitFor(`document.querySelector('[data-tq-sidebar-ready]') !== null`);
      assert.equal(await isVisible('late-loaded-1'), true);
      assert.equal(await isVisible('late-loaded-offline-1'), false);
      await evaluate(`window.oldSide=document.querySelector('#sidebar-shell');const replacement=document.createElement('aside');replacement.id='sidebar-shell';replacement.className='side-nav side-nav--expanded';oldSide.replaceWith(replacement);__mountMore('replacement')`);
      await waitFor(`__moreClicks.length === 5`);
      assert.equal(await evaluate(`oldSide.querySelector('[data-tq-section], [data-tq-section-title]') || (oldSide.hasAttribute('data-tq-sidebar-ready') ? true : null)`), null, 'detached sidebar markers are released');
      await evaluate(`__finishMore('replacement')`);
      await waitFor(`document.querySelector('[data-tq-sidebar-ready]') !== null`);
      assert.equal(await isVisible('replacement-loaded-offline-1'), false);
    });

    await t.test('late stalled pagination preserves section headings through replacements, toggles and remounts', async () => {
      await navigate('tests/fixtures/sidebar-more.html');
      await evaluate(`__finishMore('followed');__finishMore('recommended')`);
      await waitFor(`__moreClicks.length === 3`);
      await evaluate(`__finishMore('followed')`);
      await waitFor(`document.querySelector('#sidebar-shell').hasAttribute('data-tq-sidebar-ready')`);
      const heading = () => evaluate(`getComputedStyle(document.querySelector('#followed header'),'::before').content`);
      const width = () => evaluate(`document.querySelector('#sidebar-shell').getBoundingClientRect().width`);
      assert.equal(await heading(), '"Followed"');
      await evaluate(`__mountMore('refresh', {disabled:true})`);
      await evaluate(`document.querySelector('#sidebar-shell').insertAdjacentHTML('beforeend','<section class="side-nav-section" aria-label="Other recommendations"><header id="pending-other-heading"><span>Other recommendations</span></header></section>')`);
      assert.equal(await heading(), '"Followed"', 'a late disabled list cannot revert existing headings');
      assert.equal(await evaluate(`getComputedStyle(document.querySelector('#pending-other-heading'),'::before').content`), 'none', 'unrecognized sections keep their native headings while filtering waits');
      assert.equal(await evaluate(`getComputedStyle(document.querySelector('#refresh header'),'::before').content`), '"Recommended"', 'new headings do not wait for pagination');
      assert.equal(await width(), 144);
      assert.equal(await isVisible('refresh-more'), false, 'pending pagination does not expose native links');
      assert.equal(await isVisible('followed-offline'), true, 'filtering still waits for pagination');
      assert.equal(await evaluate(`document.querySelector('#sidebar-shell').hasAttribute('data-tq-sidebar-ready')`), false);
      await evaluate(`document.querySelector('#followed header').outerHTML='<header><span>Followed Channels</span></header>';history.pushState({},'', '?sidebar-refresh')`);
      assert.equal(await heading(), '"Followed"', 'React heading replacements are labelled while pagination waits');
      await evaluate(`__storagePatch({sidebarLabels:false})`);
      assert.equal(await width(), 240);
      assert.equal(await heading(), '"Followed"', 'section headings work independently of compact rows');
      await evaluate(`__storagePatch({sidebarLabels:true,sidebarSections:false})`);
      assert.equal(await heading(), 'none');
      assert.equal(await evaluate(`document.querySelector('#followed header span').checkVisibility({checkVisibilityCSS:true})`), true, 'the section switch restores native heading content');
      await evaluate(`__storagePatch({sidebarSections:true})`);
      assert.equal(await heading(), '"Followed"');
      await evaluate(`__storagePatch({enabled:false})`);
      assert.equal(await heading(), 'none');
      assert.equal(await evaluate(`document.querySelector('[data-tq-sidebar-headings], [data-tq-section-title]')`), null, 'pause removes heading markers');
      await evaluate(`__storagePatch({enabled:true})`);
      assert.equal(await heading(), '"Followed"');
      await evaluate(`window.previousSide=document.querySelector('#sidebar-shell');const replacement=previousSide.cloneNode(true);previousSide.replaceWith(replacement);__mountNativeSidebar(replacement)`);
      assert.equal(await heading(), '"Followed"', 'remounts restore headings despite stalled pagination');
      assert.equal(await evaluate(`previousSide.hasAttribute('data-tq-sidebar-headings') || previousSide.querySelector('[data-tq-section-title]') !== null`), false, 'detached heading markers are released');
      await evaluate(`document.querySelector('[data-a-target="side-nav-arrow"]').click()`);
      await waitFor(`document.querySelector('#sidebar-shell').classList.contains('side-nav--collapsed')`);
      assert.equal(await evaluate(`document.querySelector('#sidebar-shell').hasAttribute('data-tq-sidebar-headings')`), false, 'manual collapse restores native headers');
      await evaluate(`document.querySelector('[data-a-target="side-nav-arrow"]').click()`);
      await waitFor(`document.querySelector('#sidebar-shell').hasAttribute('data-tq-sidebar-headings')`);
      assert.equal(await heading(), '"Followed"');
      await evaluate(`__storagePatch({enabled:false})`);
      assert.equal(await heading(), 'none');
    });

    await t.test('stalled pagination keeps compact rows through toggles, pause and remounts', async () => {
      await navigate('tests/fixtures/sidebar-more.html');
      await waitFor(`__moreClicks.length === 2`);
      const width = () => evaluate(`document.querySelector('#sidebar-shell').getBoundingClientRect().width`);
      assert.equal(await width(), 144, 'pending pages never block compact sizing');
      assert.equal(await isVisible('followed-more'), false, 'stalled pagination stays hidden');
      assert.equal(await isVisible('followed-offline'), true, 'filtering waits for pagination');
      await evaluate(`__storagePatch({sidebarLabels:false})`);
      assert.equal(await width(), 240);
      await evaluate(`__storagePatch({sidebarLabels:true});history.pushState({},'', '?stalled');document.querySelector('#followed-live .side-nav-card__metadata').textContent='Updated'`);
      assert.equal(await width(), 144);
      assert.equal(await evaluate(`__moreClicks.length`), 2, 'settings and mutations do not retry stalled requests');
      await evaluate(`__storagePatch({enabled:false})`);
      assert.equal(await width(), 240);
      assert.equal(await evaluate(`document.querySelector('[data-tq-sidebar-compact]')`), null);
      await evaluate(`__storagePatch({enabled:true})`);
      assert.equal(await width(), 144);
      await evaluate(`window.detachedSide=document.querySelector('#sidebar-shell');const replacement=document.createElement('aside');replacement.id='sidebar-shell';replacement.className='side-nav side-nav--expanded';detachedSide.replaceWith(replacement);__mountMore('stalled', {disabled:true})`);
      await waitFor(`document.querySelector('#sidebar-shell').hasAttribute('data-tq-sidebar-compact')`);
      assert.equal(await width(), 144, 'later mounts compact even with disabled pagination');
      assert.equal(await evaluate(`detachedSide.hasAttribute('data-tq-sidebar-compact')`), false);
      assert.equal(await isVisible('stalled-more'), false);
      await evaluate(`document.querySelector('#stalled-more').setAttribute('aria-disabled','false')`);
      await waitFor(`__morePending.has('stalled')`);
      await evaluate(`__finishMore('stalled')`);
      await waitFor(`document.querySelector('#sidebar-shell').hasAttribute('data-tq-sidebar-ready')`);
      assert.equal(await width(), 144);
      assert.equal(await isVisible('stalled-loaded-offline-1'), false, 'filtering still applies after completion');
    });

    await t.test('sidebar expansion obeys both preferences and pause during a pending request', async () => {
      await navigate('tests/fixtures/sidebar-more.html', '__stored.sidebarSections=false;__stored.sidebarLabels=false;window.__initialSidebarCollapsed=true;');
      assert.equal(await evaluate(`__moreClicks.length`), 0, 'inactive sidebar features do not click native lists');
      assert.equal(await evaluate(`__nativeSidebarClicks`), 0, 'inactive sidebar features retain native collapse');
      await evaluate(`__storagePatch({sidebarSections:true})`);
      await waitFor(`__moreClicks.length === 2`);
      assert.equal(await evaluate(`__nativeSidebarClicks`), 1, 'section filtering alone expands the sidebar to reach Show more');
      await evaluate(`__storagePatch({enabled:false});__finishMore('followed');__finishMore('recommended')`);
      await waitFor(`document.querySelector('#sidebar-shell').classList.contains('side-nav--collapsed')`);
      assert.equal(await evaluate(`__moreClicks.length`), 2, 'pause does not request the next page');
      assert.equal(await isVisible('followed-offline'), true);
      assert.equal(await isVisible('followed-more'), true);
      await evaluate(`__storagePatch({enabled:true,sidebarSections:false,sidebarLabels:true})`);
      await waitFor(`__moreClicks.length === 3`);
      await evaluate(`__finishMore('followed')`);
      await waitFor(`document.querySelector('[data-tq-sidebar-ready]') !== null`);
      assert.equal(await isVisible('followed-offline'), true, 'compact rows alone retain offline channels');
      assert.equal(await evaluate(`document.querySelector('#followed-live .side-nav-card__title').checkVisibility({checkVisibilityCSS:true})`), false);
      assert.equal(await isVisible('followed-more'), true, 'section filtering alone owns control hiding');
    });

    await t.test('sidebar scrollbar hides while scrolling works, replay times retain minutes and seeking', async () => {
      await navigate('tests/fixtures/twitch.html');
      await waitFor(`document.querySelector('#sidebar-shell').hasAttribute('data-tq-sidebar-ready')`);
      assert.equal(await evaluate(`getComputedStyle(document.querySelector('.side-nav__scrollable_content')).scrollbarWidth`), 'none');
      assert.equal(await evaluate(`(()=>{const x=document.querySelector('.side-nav__scrollable_content');const filler=document.createElement('div');filler.style.height='1500px';x.append(filler);x.scrollTop=80;return x.scrollTop>0})()`), true);
      assert.equal(await evaluate(`document.querySelector('#replay-time').getAttribute('data-tq-time')`), '1:28');
      assert.equal(await evaluate(`document.querySelector('#actual-replay-time p').getAttribute('data-tq-time')`), '1:32');
      assert.equal(await evaluate(`getComputedStyle(document.querySelector('#actual-replay-time p'),'::after').content`), '"1:32"');
      assert.equal(await evaluate(`document.querySelector('#replay-time').getAttribute('href')`), '/videos/2921409707?t=1h28m10s', 'original seek target unchanged');
      await evaluate(`window.seeks=0;document.querySelector('#actual-replay-time button').addEventListener('click',()=>seeks++);document.querySelector('#actual-replay-time button').click()`);
      assert.equal(await evaluate(`seeks`), 1);
      await evaluate(`document.querySelector('#actual-replay-time p').textContent='5:26'`);
      assert.equal(await evaluate(`document.querySelector('#actual-replay-time p').getAttribute('data-tq-time')`), '0:05', 'under-hour timestamps retain hours:minutes format');
      await evaluate(`document.querySelector('#messages').insertAdjacentHTML('beforeend','<div class="video-chat"><div class="vod-message__header"><button><p id="late-time">12:05:59</p></button></div></div>')`);
      assert.equal(await evaluate(`document.querySelector('#late-time').getAttribute('data-tq-time')`), '12:05');
      await evaluate(`__storagePatch({chatTimestamps:false})`);
      assert.equal(await evaluate(`document.querySelector('#late-time').hasAttribute('data-tq-time')`), false);
      assert.equal(await evaluate(`document.querySelector('#late-time').textContent`), '12:05:59', 'pausing formatting restores full native seconds');
    });

    await t.test('pause disconnects observers after asynchronous sidebar restoration and resumes on remount', async () => {
      await navigate('tests/fixtures/twitch.html', `window.__initialSidebarCollapsed=true;window.activeObservers=new Set();window.MutationObserver=class extends MutationObserver{observe(...args){super.observe(...args);activeObservers.add(this)}disconnect(){super.disconnect();activeObservers.delete(this)}}`);
      await waitFor(`document.querySelector('#sidebar-shell').classList.contains('side-nav--expanded')`);
      await evaluate(`__storagePatch({enabled:false})`);
      await waitFor(`document.querySelector('#sidebar-shell').classList.contains('side-nav--collapsed') && activeObservers.size===0`);
      await evaluate(`const old=document.querySelector('#sidebar-shell');const replacement=old.cloneNode(true);old.replaceWith(replacement);__mountNativeSidebar(replacement);document.querySelector('.top-nav').insertAdjacentHTML('beforeend','<button id="paused-turbo">Gift Turbo</button>')`);
      assert.equal(await evaluate(`document.querySelector('#paused-turbo').hasAttribute('data-tq-top-extra')`), false, 'paused navigation is not scanned');
      await evaluate(`__storagePatch({enabled:true})`);
      await waitFor(`document.querySelector('#sidebar-shell').classList.contains('side-nav--expanded')`);
      assert.equal(await isVisible('paused-turbo'), false, 'resume discovers new navigation controls');
      await evaluate(`__storagePatch({enabled:false});__storagePatch({enabled:true})`);
      await waitFor(`document.querySelector('#sidebar-shell').classList.contains('side-nav--expanded')`);
      await evaluate(`document.querySelector('#paused-turbo').textContent='Account'`);
      assert.equal(await isVisible('paused-turbo'), true, 'fast resume reconnects navigation observation');
      await evaluate(`__storagePatch({enabled:false})`);
      await waitFor(`activeObservers.size===0`);
    });

    await t.test('sidebar allowlist labels, offline transitions and unexpected third-line captions', async () => {
      await navigate('tests/fixtures/twitch.html', '__stored.sidebarHeadings = false;');
      await waitFor(`document.querySelector('#sidebar-shell').hasAttribute('data-tq-sidebar-ready')`);
      assert.deepEqual(await evaluate(`[...document.querySelectorAll('.side-nav-section')].filter(x=>x.checkVisibility({checkVisibilityCSS:true})).map(x=>x.getAttribute('data-tq-section'))`), ['Followed','Recommended','Similar']);
      for (const [id,title] of [['sidebar-heading','Followed'],['live-heading','Recommended'],['similar-heading','Similar']]) {
        assert.equal(await evaluate(`getComputedStyle(document.getElementById(${JSON.stringify(id)}),'::before').content`), JSON.stringify(title));
      }
      const originalHeight = await evaluate(`document.querySelector('#channel-row').getBoundingClientRect().height`);
      await evaluate(`document.querySelector('#sidebar-channel-details > :first-child').insertAdjacentHTML('beforeend','<span id="late-stray" style="min-height:40px;font-size:20px">T...</span>'); document.querySelector('#sidebar-nav').insertAdjacentHTML('beforeend','<div id="late-section" class="side-nav-section" aria-label="Other recommendations"><header>Other recommendations</header><p>Extra section</p></div>')`);
      assert.equal(await isVisible('late-stray'), false);
      assert.equal(await isVisible('late-section'), false);
      assert.equal(await evaluate(`document.querySelector('#channel-row').getBoundingClientRect().height`), originalHeight, 'hidden caption creates no third row');
      await evaluate(`document.querySelector('#channel-row').classList.add('side-nav-card__link--offline')`);
      assert.equal(await isVisible('channel-row'), false);
      assert.equal(await evaluate(`document.querySelector('#channel-row').closest('.tw-transition').getBoundingClientRect().height`), 0, 'offline transition wrapper leaves no gap');
      await evaluate(`document.querySelector('#channel-row').classList.remove('side-nav-card__link--offline')`);
      assert.equal(await isVisible('viewer-count'), true, 'channel returning online reappears');
      await evaluate(`__storagePatch({sidebarSections:false})`);
      for (const id of ['offline-channel','other-section','sidebar-for-you','sidebar-streak']) assert.equal(await isVisible(id), true, `${id} restores with section filtering paused`);
    });

    await t.test('native sidebar handles saved collapse, fast toggles, remounts and late navigation controls', async () => {
      await navigate('tests/fixtures/twitch.html', 'window.__initialSidebarCollapsed = true;');
      await waitFor(`document.querySelector('#sidebar-shell').classList.contains('side-nav--expanded')`);
      assert.equal(await evaluate(`__nativeSidebarClicks`), 1, 'native expansion restores metadata omitted by Twitch collapsed rows');
      assert.equal(await isVisible('viewer-count'), true);
      assert.equal(await isVisible('sidebar-game'), true);
      await evaluate(`__storagePatch({enabled:false})`);
      await waitFor(`document.querySelector('#sidebar-shell').classList.contains('side-nav--collapsed') && __nativeSidebarClicks === 2`);
      await evaluate(`__storagePatch({enabled:true}); __storagePatch({enabled:false})`);
      await waitFor(`document.querySelector('#sidebar-shell').classList.contains('side-nav--collapsed') && __nativeSidebarClicks === 4`);
      await evaluate(`__storagePatch({enabled:true})`);
      await waitFor(`document.querySelector('#sidebar-shell').classList.contains('side-nav--expanded')`);
      await evaluate(`(()=>{
        const old=document.querySelector('#sidebar-shell'), replacement=old.cloneNode(true);
        old.replaceWith(replacement); __mountNativeSidebar(replacement); __setNativeSidebarExpanded(false);
      })()`);
      await waitFor(`document.querySelector('#sidebar-shell').classList.contains('side-nav--expanded')`);
      assert.equal(await isVisible('avatar'), true, 'composite avatar without side-nav-card__avatar survives remount');
      assert.equal(await isVisible('viewer-count'), true, 'count survives native sidebar remount');
      await evaluate(`document.querySelector('.top-nav').insertAdjacentHTML('beforeend', '<div><button id="late-turbo"><div data-a-target="tw-core-button-label-text">Gift Turbo</div></button></div>')`);
      assert.equal(await isVisible('late-turbo'), false, 'text-only control inserted later is hidden');
      await evaluate(`document.querySelector('#late-turbo').textContent='Account'`);
      assert.equal(await isVisible('late-turbo'), true, 'reused control is unmarked if its purpose changes');
      await evaluate(`__storagePatch({topNavigation:false}); document.querySelector('#late-turbo').textContent='Gift Turbo'`);
      assert.equal(await isVisible('late-turbo'), true, 'navigation switch restores text-only controls');
    });
    await t.test('promoted followed cards keep an unclipped avatar, count and game in a normal compact row', async () => {
      await navigate('tests/fixtures/promoted-sidebar.html');
      const href = await evaluate(`(()=>{
        const row=document.querySelector('#promoted-row');
        const targets={avatar:'.tw-avatar',status:'.side-nav-card__live-status',count:'.side-nav-card__live-status span[aria-hidden="true"]',game:'.side-nav-promoted-followed-card__content p',title:'.side-nav-promoted-followed-card__title',sponsor:'.side-nav-promoted-followed-card__sponsorship',gradient:'.side-nav-promoted-followed-card__gradient',tooltip:'.side-nav-card__link__tooltip-arrow',art:'.tw-avatar + img'};
        for(const [id,selector] of Object.entries(targets))row.querySelector(selector).id='promoted-'+id;
        window.promotedClicks=0;row.addEventListener('click',event=>{event.preventDefault();promotedClicks++});return row.getAttribute('href');
      })()`);
      for (const id of ['promoted-avatar','promoted-count','promoted-game']) assert.equal(await isVisible(id), true, `${id} remains visible`);
      for (const id of ['promoted-title','promoted-sponsor','promoted-gradient','promoted-tooltip','promoted-art']) assert.equal(await isVisible(id), false, `${id} is hidden`);
      const geometry = () => evaluate(`(()=>{const rect=id=>{const r=document.getElementById(id).getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height}};return Object.fromEntries(['promoted-row','promoted-avatar','promoted-status','promoted-game','reference-row'].map(id=>[id,rect(id)]))})()`);
      const rects = await geometry(), row = rects['promoted-row'], avatar = rects['promoted-avatar'], count = rects['promoted-status'], game = rects['promoted-game'];
      assert.equal(row.width, 144);
      assert.equal(row.height, rects['reference-row'].height, `same compact height as an ordinary channel`);
      assert.equal(avatar.width, 26); assert.equal(avatar.height, 26);
      assert.ok(avatar.y >= row.y && avatar.bottom <= row.bottom, `the full avatar stays inside its row`);
      assert.ok(count.x >= avatar.right, `count appears beside the avatar`);
      assert.equal(count.x, game.x, `game aligns with the count`);
      assert.ok(game.y >= count.bottom && game.right <= row.right, `game fits below the count`);
      assert.equal(await evaluate(`getComputedStyle(document.querySelector('#promoted-count')).fontSize`), '13px');
      assert.equal(await evaluate(`getComputedStyle(document.querySelector('#promoted-game')).fontSize`), '12px');
      await evaluate(`document.querySelector('#promoted-count').textContent='101K';const game=document.querySelector('#promoted-game');game.textContent='Another current game';game.title='Another current game';document.querySelector('#promoted-row').click()`);
      assert.equal(await evaluate(`promotedClicks`), 1, `native link handlers survive`);
      assert.equal((await geometry())['promoted-row'].height, row.height, `native count/game updates preserve row height`);
      await evaluate(`__storagePatch({sidebarLabels:false})`);
      for (const id of ['promoted-title','promoted-sponsor','promoted-gradient']) assert.equal(await isVisible(id), true, `${id} restores`);
      assert.ok((await geometry())['promoted-row'].height > row.height, `native card sizing restores`);
      assert.equal(await evaluate(`document.querySelector('#promoted-row').getAttribute('href')`), href, `native destination stays intact`);
    });

    await t.test('shared-stream avatars keep the channel portrait and a smaller guest badge', async () => {
      await navigate('tests/fixtures/promoted-sidebar.html');
      const geometry = () => evaluate(`(() => {
        const row = document.querySelector('#shared-row');
        const cell = row.firstElementChild.getBoundingClientRect();
        const [host, guest] = [...row.querySelectorAll('.tw-image-avatar')].map(img => img.getBoundingClientRect());
        const badge = row.querySelector('.primary-with-small-avatar__mini-avatar').getBoundingClientRect();
        return {
          widths: [host.width, guest.width],
          heights: [host.height, guest.height],
          fitsCell: cell.left === host.left && cell.top === host.top &&
            cell.right === badge.right && cell.bottom === badge.bottom &&
            badge.left > host.left && badge.top > host.top,
          hostVisible: document.elementFromPoint(host.x + 8, host.y + 8)?.alt === 'Example host and guest'
        };
      })()`);
      const compact = { widths: [26, 12], heights: [26, 12], fitsCell: true, hostVisible: true };
      assert.deepEqual(await geometry(), compact);
      await evaluate(`__storagePatch({enabled:false})`);
      assert.deepEqual((await geometry()).widths, [40, 16], 'pause restores native avatar sizing');
      await evaluate(`__storagePatch({enabled:true}); const row = document.querySelector('#shared-row'); row.replaceWith(row.cloneNode(true));`);
      assert.deepEqual(await geometry(), compact, 'a later row gets the same compact avatar layout');
    });

};
