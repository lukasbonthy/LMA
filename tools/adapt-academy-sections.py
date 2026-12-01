#!/usr/bin/env python3
"""Adapt the restored About, tracks, and study sections of the academy export."""

from html import escape
import json
from pathlib import Path
import re


DIST = Path(__file__).resolve().parents[1] / 'dist/client'
COPY = {
    'about': 'About the academy',
    'introduction': 'What gives you financial room to choose? How does a passage of Scripture change the way you treat someone? When a plan fails, what deserves a second try? The academy opens each subject with a real decision, then takes you through the reasoning behind it.',
    'tracks': 'Three paths to grow',
    'study_label': 'How to study',
    'study': 'Follow the example in a lesson, then try the exercise with a situation of your own. When a lesson links to Scripture, open the passage and read the surrounding verses before you reflect.',
    'practice': 'Before moving on, explain the idea in your own words. Choose one part to try this week and give yourself time to see what happens.',
    'servicesLabel': 'What you’ll practice',
    'services': ['Build financial stability', 'Develop skills that create value', 'Read the Bible in context', 'Make room for prayer', 'Learn from setbacks'],
    'background': 'The first course in each track covers the foundations. You can return to any lesson when you need a refresher.',
    'start': 'Start learning',
    'browse': 'Browse courses',
    'top': 'Back to top',
    'legal': '© Lukas’s Mindset Academy',
    'credit': 'Motion design by Orchestrated',
}
TRACKS = [
    ('wealth', 'Wealth', 'money-foundations', ['Money foundations', 'Useful skills', 'Investing']),
    ('god', 'God', 'start-with-jesus', ['Following Jesus', 'Reading the Bible', 'Prayer']),
    ('mindset', 'Mindset', 'build-discipline', ['Growth', 'Attention', 'Learning from setbacks']),
]
TRACK_SENTENCE = [
    'Learn how money, skills, and ownership work together in ',
    '. Explore the Bible and everyday faith in ',
    '. Learn to direct your attention and adjust after setbacks in ',
    '.',
]
CATALOG = '#academy-course-library'
TOP = '#academy-hero-root'
STILL_SRC = '/academy/media/study-detail.webp'
STILL_ALT = 'An open Bible on a dark green surface'


def js(value):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':'))


def once(source, old, new):
    if source.count(old) != 1:
        raise ValueError(f'Expected one occurrence of {old[:100]!r}')
    return source.replace(old, new, 1)


def replace_span(source, start, stop, replacement):
    if source.count(start) != 1 or source.count(stop) != 1:
        raise ValueError(f'Could not locate unique span {start!r} through {stop!r}')
    begin = source.index(start)
    end = source.index(stop, begin)
    return source[:begin] + replacement + source[end:]


def intro_data():
    return {key: COPY[key] for key in ('introduction', 'servicesLabel', 'services', 'background')}


def track_copy_js():
    nodes = []
    for index, (track, name, course, _) in enumerate(TRACKS):
        nodes += [js(TRACK_SENTENCE[index]), (
            '(0,i.jsx)("a",{className:aR().link,href:' + js(CATALOG)
            + ',"data-hover-panel":' + js(track) + ',"data-academy-course":' + js(course)
            + ',"aria-haspopup":"dialog",onClick:openAcademyCourse,children:' + js(name) + '})'
        )]
    nodes.append(js(TRACK_SENTENCE[-1]))
    return ','.join(nodes)


def track_copy_html():
    sentence = escape(TRACK_SENTENCE[0])
    for index, (track, name, course, _) in enumerate(TRACKS):
        sentence += (f'<!-- --><a class="CollaborationsSection_link__4Szt0" href="{CATALOG}" '
                     f'data-hover-panel="{track}" data-academy-course="{course}" aria-haspopup="dialog">{escape(name)}</a><!-- -->'
                     + escape(TRACK_SENTENCE[index + 1]))
    return sentence


def change_home(source):
    start = "let et=JSON.parse('{\"introduction\":"
    stop = "');var ea=a(7013)"
    source = replace_span(source, start, stop, 'let et=JSON.parse(\'' + js(intro_data()))
    source = once(source, 'className:"sr-only",children:"About"', f'className:"sr-only",children:{js(COPY["about"])}')

    # Keep the original sticky hover effects and ticker. The three links open the academy reader.
    follower_start = '(0,i.jsx)("div",{className:ak().stack,children:(0,i.jsx)(ab.R,{variant:"awards",open:"awards"===r})})'
    follower_stop = ']}),document.body)}var a_='
    follower_stacks = '["wealth","god","mindset"].map(track=>(0,i.jsx)("div",{className:ak().stack,children:(0,i.jsx)(ab.R,{variant:track,open:track===r})},track))'
    source = once(source, '"aria-hidden":"true",children:[' + follower_start,
                  '"aria-hidden":"true",children:' + follower_start)
    source = replace_span(source, follower_start, follower_stop, follower_stacks)
    source = once(source, follower_stacks + follower_stop,
                  follower_stacks + follower_stop.removeprefix(']'))

    track_component = '''function aE(){
    const heading=(0,s.useRef)(null),copy=(0,s.useRef)(null);
    (0,s.useEffect)(()=>{
        const paragraph=copy.current;
        if (!paragraph) return;
        const reveal=ee(paragraph,{scrollSpacing:!0,leading:[heading.current].filter(Boolean)});
        const announce=(detail)=>window.dispatchEvent(new CustomEvent(aS,{detail}));
        const section=paragraph.closest("section");
        const visibility=section&&new IntersectionObserver(([entry])=>{
            if (!entry.isIntersecting) announce(null);
        });
        visibility?.observe(section);
        let releaseHover=[];
        const updateHover=()=>{
            for (const release of releaseHover) release();
            releaseHover=[];
            if (!window.matchMedia("(pointer: fine)").matches) return;
            for (const link of paragraph.querySelectorAll("[data-hover-panel]")) {
                const ripple=(0,ad._)(link);
                link.dataset.sticky="true";
                const releaseSticky=(0,au.Y)(link,{
                    onEngage:()=>{ripple.setActive(!0);announce(link.dataset.hoverPanel)},
                    onRelease:()=>{ripple.setActive(!1);announce(null)}
                });
                releaseHover.push(()=>{releaseSticky();ripple.destroy();delete link.dataset.sticky});
            }
        };
        updateHover();
        let width=window.innerWidth,timer;
        const resize=()=>{
            clearTimeout(timer);
            timer=setTimeout(()=>{
                if (window.innerWidth===width) return;
                width=window.innerWidth;
                reveal.rebuild();
                updateHover();
            },200);
        };
        window.addEventListener("resize",resize);
        return ()=>{
            window.removeEventListener("resize",resize);
            clearTimeout(timer);
            visibility?.disconnect();
            for (const release of releaseHover) release();
            reveal.destroy();
        };
    },[]);
    function openAcademyCourse(event){
        event.preventDefault();
        window.dispatchEvent(new CustomEvent(aS,{detail:null}));
        (0,aP.Ij)("hoverOut",event.clientX/window.innerWidth);
    }
    return(0,i.jsxs)("section",{className:aR().collaborations,children:[
        (0,i.jsxs)("div",{className:aR().block,children:[
            (0,i.jsx)("h2",{ref:heading,className:aR().eyebrow,children:TRACK_HEADING}),
            (0,i.jsxs)("p",{ref:copy,className:aR().text,children:[TRACK_SENTENCE]})
        ]}),(0,i.jsx)(aC,{})
    ]});
}'''.replace('TRACK_HEADING', js(COPY['tracks'])).replace('TRACK_SENTENCE', track_copy_js())
    source = replace_span(source, 'function aE(){', 'function aN(e){', track_component)

    # Keep the original footer copy timelines, image registration and link ripple.
    start = source.index('function af(){')
    end = source.index('var ag=a(8477)', start)
    footer = source[start:end]
    footer = once(footer, ',w=(0,s.useRef)(null),x=(0,s.useRef)(null),[b,M]=(0,s.useState)(!1),[k,A]=(0,s.useState)(!1),[S,C]=(0,s.useState)(null)', '')
    footer = once(footer, 'A(window.matchMedia("(pointer: coarse)").matches),c.textContent=(0,tJ.hS)(),c.setAttribute("aria-label",`${(0,tJ.hS)()}, copy e-mail address`);', '')
    footer = once(footer, '(0,s.useEffect)(()=>{if(!b)return;let e=setTimeout(()=>M(!1),2200);return()=>clearTimeout(e)},[b]),', '')
    footer = once(footer, 'children:"Working together"', f'children:{js(COPY["study_label"])}')
    footer = replace_span(footer, '(0,i.jsxs)("p",{ref:t,className:am().text,children:[', ']})]}),(0,i.jsxs)("div",{className:am().handsOnBlock',
                          '(0,i.jsx)("p",{ref:t,className:am().text,children:' + js(COPY['study']))
    footer = once(footer, js(COPY['study']) + ']})', js(COPY['study']) + '})')
    footer = replace_span(footer, 'children:"Other times I’m hands-on:', '}),(0,i.jsx)("div",{ref:a,className:am().buttonWrap', 'children:' + js(COPY['practice']))
    footer = once(footer, 'children:(0,i.jsx)(as,{})', 'children:' + compact_cta_js())
    footer = once(footer, '(0,eW.hd)("/assets/images/portrait.webp"),alt:"Portrait of Joris"',
                  '(0,eW.hd)(' + js(STILL_SRC) + '),alt:' + js(STILL_ALT))
    footer = footer[:footer.index('(0,i.jsxs)("div",{ref:w,className:am().contactText,children:[')] + study_cta_js()
    return source[:start] + footer + source[end:]


def compact_cta_js():
    return ('(0,i.jsx)("a",{href:' + js(CATALOG) + ',className:"Button_button__I0_Mb CopyEmailButton_copyEmailButton__UIuji",'
            'children:(0,i.jsx)("span",{className:"CopyEmailButton_surface__lBLIK",'
            'children:(0,i.jsx)("span",{className:"CopyEmailButton_content__Lwo_a",children:'
            '(0,i.jsx)("span",{className:"CopyEmailButton_label__3NCIV Copy_sizeXs__fSPI_",children:' + js(COPY['browse']) + '})})})})')


def study_cta_js():
    return '''(0,i.jsxs)("div",{className:am().contactText,children:[
            (0,i.jsx)("h2",{ref:o,className:am().eyebrow,children:START_TEXT}),
            (0,i.jsx)("div",{ref:c,className:am().contactEmailWrap,children:
                (0,i.jsx)("a",{ref:l,className:am().contactEmail,href:CATALOG_HASH,children:BROWSE_TEXT})}),
            (0,i.jsx)("div",{ref:h,className:am().contactMeta,children:
                (0,i.jsx)("a",{ref:p,className:am().linkedIn,"data-hover-scale":!0,href:TOP_HASH,children:
                    (0,i.jsx)("span",{className:am().linkedInLabel,children:TOP_TEXT})})})
        ]})]}),(0,i.jsxs)("footer",{className:am().legal,children:[
            (0,i.jsx)("span",{children:LEGAL_TEXT}),
            (0,i.jsx)("a",{href:"https://orchestrated.nl/",target:"_blank",rel:"noopener noreferrer",children:CREDIT_TEXT})
        ]})]})}'''.replace('START_TEXT', js(COPY['start'])).replace('CATALOG_HASH', js(CATALOG)).replace('BROWSE_TEXT', js(COPY['browse'])).replace('TOP_HASH', js(TOP)).replace('TOP_TEXT', js(COPY['top'])).replace('LEGAL_TEXT', js(COPY['legal'])).replace('CREDIT_TEXT', js(COPY['credit']))


def change_ticker(source):
    anchor = 'function v(e){let{variant:t,copy:r=0,sizes:n,itemProps:a}=e;'
    previews = {track: topics for track, _, _, topics in TRACKS}
    return once(source, anchor, anchor + 'const topics=' + js(previews) + '[t];'
                'if(topics)return(0,i.jsx)("div",{className:`${g().group} ${g().groupCentered}`,"aria-hidden":r>0,'
                'children:topics.map(topic=>(0,i.jsx)("span",{className:g().clientItem,children:topic},topic))});')


def change_html(source):
    source = once(source, '<h2 class="sr-only">About</h2>', f'<h2 class="sr-only">{escape(COPY["about"])}</h2>')
    source = re.sub(r'(<p class="AboutSection_content__iWHE5">).*?(</p>)',
                    lambda match: match[1] + escape(COPY['introduction']) + match[2], source, count=1)
    section_class = '<section class="CollaborationsSection_collaborations__F0W_j">'
    old_tracks = section_html(source, section_class)
    tracks = (section_class + '<div class="CollaborationsSection_block__k_KI_">'
              '<h2 class="CollaborationsSection_eyebrow__F4lnt">' + escape(COPY['tracks']) + '</h2>'
              '<p class="CollaborationsSection_text__KyuP5">' + track_copy_html() + '</p></div></section>')
    source = once(source, old_tracks, tracks)

    old_footer = section_html(source, '<section class="BottomSpacer_bottomSpacer__7maK8">')
    footer = once(old_footer, '>Working together</h2>', '>' + escape(COPY['study_label']) + '</h2>')
    footer = replace_span(footer, '>Orchestrated is built around one idea:', '</p></div><div class="BottomSpacer_handsOnBlock', '>' + escape(COPY['study']))
    footer = replace_span(footer, '>Other times I’m hands-on:', '</p><div class="BottomSpacer_buttonWrap', '>' + escape(COPY['practice']))
    compact = ('<div class="BottomSpacer_buttonWrap__JhwBg"><a href="' + CATALOG + '" class="Button_button__I0_Mb CopyEmailButton_copyEmailButton__UIuji">'
               '<span class="CopyEmailButton_surface__lBLIK"><span class="CopyEmailButton_content__Lwo_a">'
               '<span class="CopyEmailButton_label__3NCIV Copy_sizeXs__fSPI_">' + escape(COPY['browse']) + '</span></span></span></a></div></div>')
    footer = replace_span(footer, '<div class="BottomSpacer_buttonWrap__JhwBg">', '<div class="BottomSpacer_contactBlock', compact)
    footer = once(footer, 'src="/assets/images/portrait.webp" alt="Portrait of Joris"', f'src="{STILL_SRC}" alt="{STILL_ALT}"')
    footer = once(footer, '>What I do</h3>', '>' + escape(COPY['servicesLabel']) + '</h3>')
    footer = replace_span(footer, '<li>Motion direction</li>', '</ul>',
                          ''.join(f'<li>{escape(service)}</li>' for service in COPY['services']))
    footer = replace_span(footer, '>13 years in motion,', '</p></div></div>', '>' + escape(COPY['background']))
    footer = footer[:footer.index('<div class="BottomSpacer_contactText__uDnPV">')] + (
        '<div class="BottomSpacer_contactText__uDnPV"><h2 class="BottomSpacer_eyebrow__QTSQN">' + escape(COPY['start']) + '</h2>'
        '<div class="BottomSpacer_contactEmailWrap__dtSzM"><a class="BottomSpacer_contactEmail__Bfq5Y" href="' + CATALOG + '">' + escape(COPY['browse']) + '</a></div>'
        '<div class="BottomSpacer_contactMeta__LVnFQ"><a class="BottomSpacer_linkedIn__LJ9Mx" data-hover-scale="true" href="' + TOP + '">'
        '<span class="BottomSpacer_linkedInLabel__gO17E">' + escape(COPY['top']) + '</span></a></div></div></div>'
        '<footer class="BottomSpacer_legal__hKz5I"><span>' + escape(COPY['legal']) + '</span>'
        '<a href="https://orchestrated.nl/" target="_blank" rel="noopener noreferrer">' + escape(COPY['credit']) + '</a></footer></section>')
    return once(source, old_footer, footer)


def section_html(source, start):
    begin = source.index(start)
    end = source.index('</section>', begin) + len('</section>')
    return source[begin:end]


def replace_pattern(source, pattern, render):
    output, count = re.subn(pattern, render, source)
    if count != 1:
        raise ValueError(f'Expected one adapted academy copy anchor: {pattern!r}')
    return output


def sync_home(source):
    source = replace_pattern(source, r'let et=JSON\.parse\(.+?\);var ea=a\(7013\)',
                             lambda _: 'let et=JSON.parse(' + js(js(intro_data())) + ');var ea=a(7013)')
    source = replace_pattern(source, r'(ref:copy,className:aR\(\)\.text,children:\[).*(\]\}\))',
                             lambda match: match[1] + track_copy_js() + match[2])
    for ref, key in (('t', 'study'), ('r', 'practice')):
        pattern = r'(ref:' + ref + r',className:am\(\)\.text,children:)"(?:\\.|[^"\\])*"'
        source = replace_pattern(source, pattern, lambda match: match[1] + js(COPY[key]))
    return source


def sync_ticker(source):
    previews = {track: topics for track, _, _, topics in TRACKS}
    return replace_pattern(source, r'const topics=\{[^{}]+\}\[t\];', lambda _: 'const topics=' + js(previews) + '[t];')


def sync_html(source):
    source = replace_pattern(source, r'(<p class="AboutSection_content__iWHE5">).*?(</p>)',
                             lambda match: match[1] + escape(COPY['introduction']) + match[2])
    source = replace_pattern(source, r'(<p class="CollaborationsSection_text__KyuP5">).*?(</p>)',
                             lambda match: match[1] + track_copy_html() + match[2])
    old_footer = section_html(source, '<section class="BottomSpacer_bottomSpacer__7maK8">')
    texts = iter((COPY['study'], COPY['practice']))
    footer, count = re.subn(r'(<p class="BottomSpacer_text__Ancpu">).*?(</p>)',
                            lambda match: match[1] + escape(next(texts)) + match[2], old_footer, count=2)
    if count != 2:
        raise ValueError('Expected both study copy paragraphs.')
    footer = replace_pattern(footer, r'(<ul class="BottomSpacer_servicesList__Tu2Ht">).*?(</ul>)',
                             lambda match: match[1] + ''.join(f'<li>{escape(item)}</li>' for item in COPY['services']) + match[2])
    footer = replace_pattern(footer, r'(<p class="BottomSpacer_background__iYLSZ">).*?(</p>)',
                             lambda match: match[1] + escape(COPY['background']) + match[2])
    return once(source, old_footer, footer)


def run():
    html_path = DIST / 'index.html'
    (home_path,) = (DIST / '_next/static/chunks/pages').glob('index-*.js')
    (ticker_path,) = (DIST / '_next/static/chunks').glob('845-*.js')
    current = [path.read_text() for path in (html_path, home_path, ticker_path)]
    markers = [COPY['tracks'] in current[0], 'function openAcademyCourse' in current[1], 'const topics=' in current[2]]
    if all(markers):
        updated = [sync_html(current[0]), sync_home(current[1]), sync_ticker(current[2])]
    elif any(markers):
        raise RuntimeError('Partial academy section adaptation detected.')
    else:
        updated = [change_html(current[0]), change_home(current[1]), change_ticker(current[2])]
    for path, before, content in zip((html_path, home_path, ticker_path), current, updated, strict=True):
        if before != content:
            path.write_text(content)
    print('Synchronized the original academy introduction, track ticker, and study sections.')


if __name__ == '__main__':
    run()
