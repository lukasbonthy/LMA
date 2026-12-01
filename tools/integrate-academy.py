#!/usr/bin/env python3
"""Attach academy UI mounts to the mirrored Orchestrated homepage.

The page is a static Next.js export. Keep the static markup and React output
in sync so the original WebGL scene, loader, and ambient audio can hydrate.
"""

from html import escape
import json
from pathlib import Path
import re


PROJECT = Path(__file__).resolve().parents[1]
PUBLIC = PROJECT / "dist/client"
CHUNKS = PUBLIC / "_next/static/chunks/pages"
TITLE = "Lukas’s Mindset Academy"
DESCRIPTION = "Explore practical courses in wealth, Christian faith, and mindset."
HERO_MOUNT = '<div id="academy-hero-root"></div>'
GALLERY_MARKUP = '<section class="CasesGallery_gallery__lWEsd"'
GALLERY_COMPONENT = '"section",{className:eV().gallery,ref:e,children:'
GALLERY_ID = 'academy-course-library'
SCRIPTS = ("curriculum.js", "course-entry.js", "films/assets.js", "film-visuals.js", "film-transport.js", "course.js", "class-theater.js", "course-bend.js", "course-motion.js", "portals.js", "intro-reels.js", "wisdom/feed.js", "academy.js", "glass.js")
STYLES = ("academy.css", "world/practice.css", "glass.css", "learning.css", "class-scene.css", "course-motion.css", "course-entry.css", "intro-reels.css", "wisdom/feed.css", "film-visuals.css", "brand.css", "class-player.css", "class-theater.css", "course-bend.css")
PORTAL_REVISION = "academy-principles-6"
ACADEMY_REVISION = "academy-principles-6"
READER_REVISION = "academy-principles-6"


def replace_once(source, original, replacement):
    count = source.count(original)
    if count != 1:
        raise ValueError(f"Expected one occurrence of {original[:90]!r}; found {count}")
    return source.replace(original, replacement, 1)


def replace_between(source, first, last, replacement):
    if source.count(first) != 1 or source.count(last) != 1:
        raise ValueError(f"Cannot locate unique bounds: {first!r}, {last!r}")
    start = source.index(first)
    stop = source.index(last, start)
    return source[:start] + replacement + source[stop:]


def metadata():
    title = escape(TITLE)
    desc = escape(DESCRIPTION)
    return (
        f'<title data-next-head="">{title}</title>'
        f'<meta name="title" content="{title}" data-next-head=""/>'
        f'<meta name="description" content="{desc}" data-next-head=""/>'
        '<meta property="og:type" content="website" data-next-head=""/>'
        f'<meta property="og:site_name" content="{title}" data-next-head=""/>'
        f'<meta property="og:title" content="{title}" data-next-head=""/>'
        f'<meta property="og:description" content="{desc}" data-next-head=""/>'
        '<meta name="theme-color" content="#0a0a0a" data-next-head=""/>'
    )


def change_ssr(source):
    source = source.replace('media-src &#x27;self&#x27; https://orchestrated.nl;', 'media-src &#x27;self&#x27;;')
    source = replace_between(source, '<title data-next-head="">',
                             '<meta http-equiv="Content-Security-Policy"', metadata())
    source = replace_between(source, '<link rel="icon" href="/favicon.ico"',
                             '<script>if(\'scrollRestoration\' in history)',
                             '<link rel="icon" href="/academy/icon.svg?v=academy-studio-2" type="image/svg+xml" data-next-head=""/><link rel="apple-touch-icon" href="/apple-touch-icon.png?v=academy-studio-2" data-next-head=""/><meta property="og:image" content="/share.jpg?v=academy-studio-2" data-next-head=""/>')
    source = replace_once(source, "if(location.hash){history.replaceState(null,'',location.pathname+location.search)}", "")
    source = replace_once(source, 'Joris van Raaij — Motion Director at Orchestrated</h1>', f'{TITLE}</h1>')
    source = replace_once(source, 'aria-label="Play reel" data-logo-hit',
                          'aria-label="Play reel" aria-hidden="true" tabindex="-1" data-logo-hit')
    source = replace_once(source, '<button class="Button_button__I0_Mb Header_creditsButton__wSwsu"',
                          '<button class="Button_button__I0_Mb Header_creditsButton__wSwsu" aria-hidden="true" tabindex="-1"')
    source = replace_once(source, 'role="img" aria-label="Orchestrated"',
                          'role="img" aria-label="Orchestrated" aria-hidden="true"')
    spacer = '</div><div style="height:100vh" aria-hidden="true"></div>'
    source = replace_once(source, spacer, HERO_MOUNT + spacer)
    source = replace_once(source, GALLERY_MARKUP,
                          f'{GALLERY_MARKUP} id="{GALLERY_ID}" tabindex="-1"')
    scripts = ''.join(f'<script src="/academy/{name}?v={READER_REVISION}" defer></script>' for name in SCRIPTS)
    styles = ''.join(f'<link rel="stylesheet" href="/academy/{name}?v={READER_REVISION}">' for name in STYLES)
    source = replace_once(source, '</head>', styles + scripts + '</head>')
    source = re.sub(r'(/_next/static/chunks/pages/_app-[\da-f]+\.js)(?=")',
                    rf'\1?v={PORTAL_REVISION}', source)
    source = re.sub(r'(/_next/static/chunks/(?:pages/index|845)-[\da-f]+\.js)(?=")',
                    rf'\1?v={ACADEMY_REVISION}', source)

    start = '<script id="__NEXT_DATA__" type="application/json">'
    start_index = source.index(start) + len(start)
    end_index = source.index('</script>', start_index)
    data = json.loads(source[start_index:end_index])
    general = data['props']['pageProps']['translation']['general']
    general.update(title=TITLE, description=DESCRIPTION)
    encoded = json.dumps(data, ensure_ascii=False, separators=(',', ':'))
    return source[:start_index] + encoded + source[end_index:]


def change_home(source):
    source = replace_once(source, 'children:"Joris van Raaij — Motion Director at Orchestrated"',
                          'children:' + json.dumps(TITLE, ensure_ascii=False))
    source = replace_once(source, '"aria-label":"Play reel","data-logo-hit":!0',
                          '"aria-label":"Play reel","aria-hidden":!0,tabIndex:-1,"data-logo-hit":!0')
    hero_end = '(0,i.jsx)("div",{className:j().indicator,ref:E,children:(0,i.jsx)(C,{})})'
    source = replace_once(source, hero_end, hero_end +
                          ',(0,i.jsx)("div",{id:"academy-hero-root",suppressHydrationWarning:!0})')
    source = replace_once(source, GALLERY_COMPONENT,
                          f'"section",{{className:eV().gallery,id:"{GALLERY_ID}",tabIndex:-1,ref:e,children:')
    before_return = '},[d,p,u]),(0,i.jsxs)("div",{ref:e.self,children:[(0,i.jsx)(q,{})'
    return replace_once(source, before_return,
                        '},[d,p,u]),(0,s.useEffect)(()=>{'
                        'document.documentElement.setAttribute("data-academy-mounted","");'
                        'window.dispatchEvent(new Event("academy:mount"))},[]),'
                        '(0,i.jsxs)("div",{ref:e.self,children:[(0,i.jsx)(q,{})')


def change_app(source):
    source = source.replace(
        '(0,eM.b)(Math.min(window.screen.width,window.screen.height)>=768)?"/assets/video/showreel_mobile.mp4":"https://orchestrated.nl/assets/video/showreel.mp4"',
        '"/assets/video/showreel_mobile.mp4"',
    )
    source = source.replace('nl.push({media:["https://orchestrated.nl"]});', '')
    source = replace_once(source, 'className:tr().logo,role:"img","aria-label":"Orchestrated"',
                          'className:tr().logo,role:"img","aria-label":"Orchestrated","aria-hidden":!0')
    source = replace_once(source, 'className:tr().creditsButton,onClick:',
                          'className:tr().creditsButton,"aria-hidden":!0,tabIndex:-1,onClick:')
    source = replace_once(source, 'overlay:s.current',
                          'overlay:(document.documentElement.hasAttribute("data-academy-reel-open")||document.documentElement.hasAttribute("data-academy-listening")||document.documentElement.hasAttribute("data-academy-wisdom-audio"))?"reel":s.current')
    original_start = 'let nd="https://orchestrated.nl/"'
    original_end = ',nv=function(){'
    title = json.dumps(TITLE, ensure_ascii=False)
    current_head = (
        'let ng=function(){let{t:e}=t3("general");return(0,u.jsxs)(tE(),{children:['
        '(0,u.jsx)("title",{children:e("title")}),(0,u.jsx)("meta",{name:"title",content:e("title")??void 0}),'
        '(0,u.jsx)("meta",{name:"description",content:e("description")??void 0}),'
        '(0,u.jsx)("meta",{property:"og:type",content:"website"}),'
        f'(0,u.jsx)("meta",{{property:"og:site_name",content:{title}}}),'
        '(0,u.jsx)("meta",{property:"og:title",content:e("title")??void 0}),'
        '(0,u.jsx)("meta",{property:"og:description",content:e("description")??void 0}),'
        '(0,u.jsx)("meta",{name:"theme-color",content:"#0a0a0a"}),'
        '(0,u.jsx)("meta",{httpEquiv:"Content-Security-Policy",content:nc}),'
        '(0,u.jsx)("meta",{name:"viewport",content:"width=device-width, initial-scale=1"}),'
        '(0,u.jsx)("link",{rel:"icon",href:"/academy/icon.svg?v=academy-studio-2",type:"image/svg+xml"}),(0,u.jsx)("link",{rel:"apple-touch-icon",href:"/apple-touch-icon.png?v=academy-studio-2"}),(0,u.jsx)("meta",{property:"og:image",content:("undefined"==typeof window?"":window.location.origin)+"/share.jpg?v=academy-studio-2"})]})}'
    )
    return replace_between(source, original_start, original_end, current_head)


def main():
    index = PUBLIC / 'index.html'
    (homepage,) = CHUNKS.glob('index-*.js')
    (application,) = CHUNKS.glob('_app-*.js')
    files = {path: path.read_text() for path in (index, homepage, application)}
    markers = (
        HERO_MOUNT in files[index],
        'academy:mount' in files[homepage],
        '/academy/icon.svg' in files[application],
    )
    if all(markers):
        print('Academy integration is already applied.')
        return
    if any(markers):
        raise RuntimeError('Partial academy integration detected. Restore all three original files before applying.')

    changes = {
        index: change_ssr(files[index]),
        homepage: change_home(files[homepage]),
        application: change_app(files[application]),
    }
    for path, contents in changes.items():
        path.write_text(contents)
    print('Academy mounts and branding added to the static page and React bundles.')


if __name__ == '__main__':
    main()
