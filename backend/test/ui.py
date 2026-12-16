import sys, os, time
from playwright.sync_api import sync_playwright
URL = sys.argv[1]; OUT = sys.argv[2]; os.makedirs(OUT, exist_ok=True)
errors = []
ROUTES = ['dashboard', 'assistant', 'checklist', 'goals', 'notes', 'diary', 'quests', 'vices', 'routine', 'vision-board', 'videos', 'challenges', 'channelings', 'workouts', 'finance', 'calendar', 'egos', 'profile']
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 1360, 'height': 900}, timezone_id='America/Sao_Paulo', locale='pt-BR')
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(f'pageerror: {e}'))
    pg.on('console', lambda m: errors.append(f'console: {m.text}') if m.type == 'error' and 'ytimg' not in m.text and 'youtube' not in m.text and 'ERR_' not in m.text else None)
    pg.goto(URL); pg.wait_for_timeout(500)
    pg.screenshot(path=f'{OUT}/00-login.png')
    pg.click('[data-a=authMode][data-m=register]'); pg.fill('[name=name]', 'Matheus'); pg.fill('[name=email]', f'ui{int(time.time())}@x.com'); pg.fill('[name=password]', 'segredo1'); pg.click('#authf button[type=submit]')
    pg.wait_for_timeout(800); pg.screenshot(path=f'{OUT}/01-onboarding.png')
    pg.click('text=Explorar com dados de exemplo'); pg.wait_for_timeout(1500)
    def close():
        for _ in range(6):
            if pg.locator('#overlay').count(): pg.keyboard.press('Escape'); pg.wait_for_timeout(120)
    for r in ROUTES:
        pg.evaluate(f"location.hash='#/{r}'"); pg.wait_for_timeout(900 if r == 'videos' else 500); close()
        pg.screenshot(path=f'{OUT}/d-{r}.png', full_page=True)
    def step(name, fn):
        try: fn(); pg.wait_for_timeout(500)
        except Exception as e: errors.append(f'FLUXO {name}: {str(e)[:200]}')
        close()
    go = lambda r: (pg.evaluate(f"location.hash='#/{r}'"), pg.wait_for_timeout(500), close())
    go('checklist')
    step('check', lambda: pg.locator('[data-a=htoggle]').nth(1).click())
    step('step', lambda: pg.locator('[data-a=hstep]').nth(1).click())
    def habit():
        pg.click('[data-a=habitNew] >> nth=0'); pg.fill('[name=label]', 'Hábito UI'); pg.click('[data-seg=freq] button[data-v=days]'); pg.click('#sv'); pg.wait_for_timeout(600)
    step('novo hábito', habit)
    go('goals')
    def goal():
        pg.click('[data-a=goalNew] >> nth=0'); pg.fill('[name=title]', 'Meta UI'); pg.fill('[name=if_then_plan]', 'Se X, Y'); pg.fill('[name=metric_target]', '10'); pg.fill('[name=metric_current]', '2'); pg.screenshot(path=f'{OUT}/m-goal.png'); pg.click('#sv'); pg.wait_for_timeout(700)
    step('meta', goal)
    def action():
        pg.locator('[data-a=actNew]').last.click(); pg.fill('[name=title]', 'Ação UI'); pg.click('#sv'); pg.wait_for_timeout(600)
        pg.locator('[data-a=actSchedule]').last.click(); pg.click('[data-seg=days] button[data-v="2"]'); pg.screenshot(path=f'{OUT}/m-schedule.png'); pg.click('#sv'); pg.wait_for_timeout(600)
        pg.locator('[data-a=actToggle]').last.click(); pg.wait_for_timeout(600)
    step('ação', action)
    step('plano', lambda: (pg.locator('[data-a=goalPlan]').first.click(), pg.wait_for_timeout(300), pg.screenshot(path=f'{OUT}/m-plan.png')))
    def review():
        pg.locator('[data-a=weekReview]').first.click(); pg.fill('[name=a]', 'avancei'); pg.click('#sv'); pg.wait_for_timeout(600)
    step('revisão', review)
    def week():
        pg.click('[data-a=weekEdit]'); pg.wait_for_timeout(200); pg.click('#sv'); pg.wait_for_timeout(500)
    step('semana', week)
    pg.screenshot(path=f'{OUT}/d-metas-after.png', full_page=True)
    go('diary')
    def diary():
        pg.click('[data-a=diaryWrite]'); pg.fill('[name=text]', 'Hoje foi bom'); pg.locator('[data-emo]').first.click(); pg.screenshot(path=f'{OUT}/m-diary.png'); pg.click('#sv'); pg.wait_for_timeout(600)
    step('diário', diary)
    go('vision-board')
    def vis():
        pg.click('[data-a=visNew] >> nth=0'); pg.click('[data-seg=kind] button[data-v=image]'); pg.set_input_files('#vf', sys.argv[3]); pg.wait_for_timeout(400); pg.fill('[name=text]', 'O que isso representa'); pg.screenshot(path=f'{OUT}/m-vision.png'); pg.click('#sv'); pg.wait_for_timeout(800)
    step('vision', vis)
    pg.screenshot(path=f'{OUT}/d-visao-after.png', full_page=True)
    go('videos'); pg.wait_for_timeout(800)
    step('vid play', lambda: (pg.locator('[data-a=vidPlay]').first.click(), pg.wait_for_timeout(800), pg.screenshot(path=f'{OUT}/m-video.png')))
    step('vid fav', lambda: pg.locator('[data-a=vidFav]').first.click())
    step('vid search', lambda: (pg.fill('#vq', 'ingles'), pg.keyboard.press('Enter'), pg.wait_for_timeout(700), pg.screenshot(path=f'{OUT}/d-videos-search.png')))
    step('vid manage', lambda: (pg.click('[data-a=vidManage]'), pg.wait_for_timeout(500), pg.screenshot(path=f'{OUT}/m-channels.png')))
    # notas
    go('notes'); pg.wait_for_timeout(700)
    step('importar vida-pessoal', lambda: (pg.click('[data-a=noteBundle]'), pg.wait_for_timeout(1200), pg.screenshot(path=f'{OUT}/d-notas-import.png', full_page=True)))
    def note_new():
        pg.click('[data-a=noteNew] >> nth=0'); pg.wait_for_timeout(700); pg.fill('#ntitle', 'Minha nota'); pg.fill('#nbody', '## Teste\n- [ ] tarefa\n**negrito** e [[Metas]]'); pg.wait_for_timeout(1300)
        pg.click('[data-a=noteMode][data-v=read]'); pg.wait_for_timeout(700); pg.screenshot(path=f'{OUT}/d-nota-lida.png', full_page=True)
    step('nova nota', note_new)
    def note_link():
        pg.click('[data-a=noteLink]'); pg.wait_for_timeout(500); pg.locator('#lres [data-k^="goal:"]').first.click(); pg.locator('#lres [data-k^="routine_block:"]').first.click(); pg.screenshot(path=f'{OUT}/m-note-link.png'); pg.click('#sv'); pg.wait_for_timeout(800)
    step('ligar nota', note_link)
    step('wiki', lambda: (pg.locator('.md a.wiki').first.click(), pg.wait_for_timeout(900), pg.screenshot(path=f'{OUT}/d-nota-wiki.png', full_page=True)))
    step('mapa', lambda: (pg.click('[data-a=noteView][data-v=map]'), pg.wait_for_timeout(1000), pg.screenshot(path=f'{OUT}/d-notas-mapa.png', full_page=True), pg.click('[data-a=noteView][data-v=list]')))
    # shorts e música
    go('videos'); pg.wait_for_timeout(800)
    step('shorts', lambda: (pg.click('[data-a=shorts]'), pg.wait_for_timeout(1200), pg.screenshot(path=f'{OUT}/d-shorts.png'), pg.click('[data-sh=next]'), pg.wait_for_timeout(500), pg.keyboard.press('Escape')))
    step('música ligar no perfil', lambda: (pg.evaluate("act('PATCH', '/api/music', { enabled: true })"), pg.wait_for_timeout(900)))
    step('música abrir', lambda: (pg.locator('#music [data-mu]').first.click(), pg.wait_for_timeout(500), pg.screenshot(path=f'{OUT}/d-music.png')))
    step('música editar', lambda: (pg.click('#music [data-mu=edit]'), pg.wait_for_timeout(300), pg.fill('[name=v]', 'https://youtu.be/iqr3khMncqM'), pg.click('#sv'), pg.wait_for_timeout(600)))
    go('channelings')
    def channel():
        pg.click('[data-a=channel] >> nth=0'); pg.wait_for_timeout(200); pg.click('#nx'); pg.locator('#acts [data-v]').first.click(); pg.click('#nx'); pg.click('#nx'); pg.click('#fin'); pg.wait_for_timeout(600)
    step('canalização', channel)
    go('quests')
    step('quest done', lambda: pg.locator('[data-a=qDone]').first.click())
    go('vices')
    def rel():
        pg.locator('[data-a=relapse]').first.click(); pg.click('[data-g=Tédio]'); b = pg.locator('#vcHold').bounding_box(); pg.mouse.move(b['x'] + 40, b['y'] + 20); pg.mouse.down(); pg.wait_for_timeout(1600); pg.mouse.up(); pg.wait_for_timeout(900); pg.locator('[data-a=review]').first.click(); pg.fill('[name=lesson]', 'ok'); pg.click('#sv')
    step('recaída', rel)
    go('workouts')
    def wo():
        pg.locator('[data-a=sessionStart]').first.click(); pg.wait_for_timeout(200); pg.locator('.modal [data-s]').first.click(); pg.click('#fin'); pg.wait_for_timeout(600)
    step('treino', wo)
    go('finance')
    step('fin', lambda: (pg.click('[data-a=finNew]'), pg.fill('[name=amount]', '12,50'), pg.click('#sv')))
    go('egos'); step('refl', lambda: pg.click('[data-a=refl][data-v=good]'))
    go('challenges'); step('desafio', lambda: pg.locator('[data-a=chCheck]').first.click())
    go('profile')
    step('accent', lambda: pg.locator('[data-a=accent]').nth(2).click())
    step('bg', lambda: pg.click('[data-a=bgMode][data-v=aurora]'))
    def tok():
        pg.click('[data-a=tokenNew]'); pg.fill('[name=n]', 'agente'); pg.click('#sv'); pg.wait_for_timeout(600); pg.screenshot(path=f'{OUT}/m-token.png')
    step('token', tok)
    pg.screenshot(path=f'{OUT}/d-dashboard-final.png')
    go('dashboard'); pg.screenshot(path=f'{OUT}/d-dashboard-final.png', full_page=True)
    # mobile
    m = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True, timezone_id='America/Sao_Paulo')
    mp = m.new_page(); mp.on('pageerror', lambda e: errors.append(f'mobile: {e}'))
    tok_ = pg.evaluate("localStorage.getItem('forja.token')")
    mp.goto(URL); mp.evaluate(f"localStorage.setItem('forja.token','{tok_}')"); mp.reload(); mp.wait_for_timeout(1200)
    for r in ['dashboard', 'goals', 'notes', 'vision-board', 'videos']:
        mp.evaluate(f"location.hash='#/{r}'"); mp.wait_for_timeout(900)
        for _ in range(5):
            if mp.locator('#overlay').count(): mp.keyboard.press('Escape'); mp.wait_for_timeout(100)
        mp.screenshot(path=f'{OUT}/m-{r}.png')
    b.close()
print('ERROS:', len(errors))
for e in errors: print(' ', e)
