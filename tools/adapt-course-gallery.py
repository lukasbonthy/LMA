#!/usr/bin/env python3
"""Wire the restored Orchestrated gallery to the academy curriculum."""

import json
import re
from html import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist/client"
BUNDLES = DIST / "_next/static/chunks/pages"
COURSE_FORMATS = (
    "landscape", "portrait", "landscape",
    "landscape", "landscape", "tall",
    "landscape", "portrait", "landscape",
)
MEDIA_SIZE = {
    "landscape": (1920, 1080),
    "portrait": (1536, 1920),
    "tall": (1152, 1920),
}
HEADER = {
    "client": "Wealth · God · Mindset",
    "title": "Course library",
    "description": "Choose a course in wealth, Christian faith, or mindset. Each chapter takes one principle into a decision where it matters.",
}


def courses():
    source = (DIST / "academy/curriculum.js").read_text()
    data = json.loads(source.removeprefix("window.AcademyCurriculum = ").removesuffix(";\n"))
    media = json.loads((ROOT / "tools/academy-media.json").read_text())
    photo_descriptions = {item["asset"]: item["alt"] for item in media}
    levels = zip(*(data[track]["courses"] for track in ("wealth", "god", "mindset")), strict=True)
    ordered = []
    for level in levels:
        for track, entry in zip(("wealth", "god", "mindset"), level, strict=True):
            ordered.append((data[track]["label"], entry))
    return [
        {
            "id": entry["id"],
            "title": entry["title"],
            "client": track,
            "description": entry["description"],
            "images": [{
                "src": f'/academy/media/{entry["id"]}.webp',
                "format": format_,
                "alt": photo_descriptions[f'/academy/media/{entry["id"]}.webp'],
            }],
        }
        for (track, entry), format_ in zip(ordered, COURSE_FORMATS, strict=True)
    ]


def replace_once(source, before, after):
    if source.count(before) != 1:
        raise ValueError(f"Gallery anchor must be unique: {before[:90]}")
    return source.replace(before, after, 1)


def change_bundle(source, entries):
    data = {
        "featured": {**HEADER, "items": [
            {"case": course["id"], "src": course["images"][0]["src"]} for course in entries
        ]},
        "items": entries,
    }
    encoded = json.dumps(json.dumps(data, separators=(",", ":"), ensure_ascii=False), ensure_ascii=False)
    source, count = re.subn(
        r"let eo=JSON\.parse\('(?:\\.|[^'\\])*'\);",
        lambda _: "let eo=JSON.parse(" + encoded + ");",
        source,
        count=1,
    )
    if count != 1:
        raise ValueError("Could not locate original case data.")

    source = replace_once(
        source,
        'function eX(e){!e.target.closest("[data-frame-action], [data-video-toggle]")&&(e$&&Math.hypot(e.clientX-e$[0],e.clientY-e$[1])>8||(0,eq.qY)(e.currentTarget.querySelector("[data-frame-action] [data-glass-surface]")))}',
        '''function eX(event){
    if(event.target.closest("[data-frame-action], [data-video-toggle]"))return;
    if(e$&&Math.hypot(event.clientX-e$[0],event.clientY-e$[1])>8)return;
    let course=event.currentTarget.querySelector("[data-academy-course]");
    if(course){course.focus({preventScroll:true});course.click()}
    else (0,eq.qY)(event.currentTarget.querySelector("[data-frame-action] [data-glass-surface]"))
}''',
    )
    source = replace_once(source, "action:l,featureIndex:n}=e", "action:l,featureIndex:n,courseId:course}=e")
    source = replace_once(
        source,
        '"data-caption":!0,children:s}):null]})}function eJ',
        '"data-caption":!0,children:course?[s,(0,i.jsx)("span",{className:"academy-gallery-progress","data-course-progress":course,hidden:!0})]:s}):null]})}function eJ',
    )
    source = replace_once(source, "let{index:t,name:a,label:r,onOpen:o}=e", "let{id:t,name:a,label:r}=e")
    source = replace_once(
        source,
        '"aria-haspopup":"dialog","aria-label":`${r}: ${a}`,onClick:()=>{o(t)},children:',
        '"aria-haspopup":"dialog","aria-label":`${r}: ${a}`,"data-academy-course":t,children:',
    )
    source = replace_once(
        source,
        'videoToggleId:`f-${e}`,action:a?(0,i.jsx)(tA,{index:e,name:a.title,label:"View case",onOpen:E}):void 0,featureIndex:e',
        'courseId:a?.id,action:a?(0,i.jsx)(tA,{id:a.id,name:a.title,label:"Open course"}):void 0,featureIndex:e',
    )
    source = replace_once(source, 'children:"Work"}),(0,i.jsx)("canvas",{className:eV().ground', 'children:"Courses"}),(0,i.jsx)("canvas",{className:eV().ground')
    source = replace_once(source, 'children:"Show more work"', 'children:"Show more courses"')
    return source


def sync_bundle(source, entries):
    """Refresh canonical course copy without changing native gallery layout or art."""
    anchor = "let eo=JSON.parse("
    start = source.index(anchor) + len(anchor)
    encoded, length = json.JSONDecoder().raw_decode(source[start:])
    data = json.loads(encoded)
    data["featured"].update(HEADER)
    by_id = {entry["id"]: entry for entry in entries}
    if set(by_id) != {item["id"] for item in data["items"]}:
        raise ValueError("The live gallery and curriculum course IDs do not match.")
    for item in data["items"]:
        course = by_id[item["id"]]
        item.update({key: course[key] for key in ("title", "client", "description")})
    encoded = json.dumps(json.dumps(data, separators=(",", ":"), ensure_ascii=False), ensure_ascii=False)
    return source[:start] + encoded + source[start + length:]


def course_figure(original, course):
    image = course["images"][0]
    format_ = image["format"]
    shell = re.match(r'<figure[^>]+><div class="CasesGallery_box[^>]+>', original)
    if not shell or f'data-format="{format_}"' not in shell[0]:
        raise ValueError(f'Unexpected shape for course {course["id"]}')
    width, height = MEDIA_SIZE[format_]
    src = escape(image["src"], quote=True)
    alt = escape(image["alt"], quote=True)
    course_id = escape(course["id"], quote=True)
    title = escape(course["title"], quote=True)
    track = escape(course["client"])
    return (
        shell[0] +
        '<div class="CasesGallery_inner__Omrab" data-inner="true">'
        f'<img src="{src}" alt="{alt}" width="{width}" height="{height}" loading="lazy" decoding="async"/></div>'
        '<div class="CasesGallery_frameActionInside___TlAc" data-frame-action="inside">'
        '<button type="button" class="CaseToggle_toggle__FXTG0" aria-haspopup="dialog"'
        f' aria-label="Open course: {title}" data-academy-course="{course_id}">'
        '<span class="CaseToggle_surface__V0y3V" data-glass-surface="true">'
        '<span class="CaseToggle_content__9hV9V" data-glass-content="true">'
        '<span class="CaseToggle_label__0g7X0" data-glass-label="true">Open course</span>'
        '<svg class="CaseToggle_icon__AkXwz" viewBox="0 0 10 10" aria-hidden="true" data-glass-icon="true">'
        '<path d="M1 5h8"></path><path d="M5 1v8"></path>'
        '</svg></span></span></button></div></div>'
        '<figcaption class="CasesGallery_caption__uP4n_" data-caption="true">'
        f'{track} — {title}<span class="academy-gallery-progress" data-course-progress="{course_id}" hidden=""></span></figcaption></figure>'
    )


def change_html(source, entries):
    start = source.index('<section class="CasesGallery_gallery')
    end = source.index("</section>", start)
    gallery = source[start:end]
    for old, new in (
        (">Work</h2>", ">Courses</h2>"),
        (">Featured</span>", f'>{escape(HEADER["client"])}</span>'),
        (">Selected work</h3>", f'>{escape(HEADER["title"])}</h3>'),
        (">A mix of recent work to showcase what I do. Check out the cases for more recordings and a little background on some projects.</p>", f'>{escape(HEADER["description"])}</p>'),
        ('class="CasesGallery_more__HoJKk" hidden=""', 'class="CasesGallery_more__HoJKk"'),
        (">Show more work</span>", ">Show more courses</span>"),
    ):
        gallery = replace_once(gallery, old, new)
    figures = list(re.finditer(r'<figure class="CasesGallery_frame[^>]+>.*?</figure>', gallery))
    if len(figures) != 6:
        raise ValueError("The original gallery should server-render six frames.")
    for match, course in reversed(list(zip(figures, entries[:6], strict=True))):
        gallery = gallery[:match.start()] + course_figure(match[0], course) + gallery[match.end():]
    return source[:start] + gallery + source[end:]


def sync_html(source, entries):
    """Keep server-rendered course labels in sync with the native gallery."""
    start = source.index('<section class="CasesGallery_gallery')
    end = source.index("</section>", start)
    gallery = source[start:end]
    for field in HEADER:
        gallery, count = re.subn(r'(data-' + field + r'="true">)[^<]*?(</\w+>)',
                                 lambda match: match[1] + escape(HEADER[field]) + match[2], gallery, count=1)
        if count != 1:
            raise ValueError(f"Could not find gallery header field {field}.")

    by_id = {entry["id"]: entry for entry in entries}

    def refresh_figure(match):
        figure = match[0]
        key = re.search(r'data-academy-course="([\w-]+)"', figure)
        if not key:
            return figure
        course = by_id[key[1]]
        title = escape(course["title"], quote=True)
        track = escape(course["client"])
        figure, aria = re.subn(r'aria-label="Open course: [^"]+"', lambda _: f'aria-label="Open course: {title}"', figure, count=1)
        figure, caption = re.subn(r'(<figcaption[^>]+>)[^<]+', lambda found: found[1] + f'{track} — {title}', figure, count=1)
        if aria != 1 or caption != 1:
            raise ValueError(f"Could not refresh labels for course {key[1]}.")
        return figure

    gallery, count = re.subn(r'<figure class="CasesGallery_frame[^>]+>.*?</figure>', refresh_figure, gallery)
    if count < 6:
        raise ValueError("The course gallery should server-render at least six frames.")
    return source[:start] + gallery + source[end:]


def main():
    index_path = DIST / "index.html"
    (bundle_path,) = BUNDLES.glob("index-*.js")
    index = index_path.read_text()
    bundle = bundle_path.read_text()
    updated = ('Show more courses' in index, 'children:"Show more courses"' in bundle)
    entries = courses()
    if all(updated):
        html = sync_html(index, entries)
        js = sync_bundle(bundle, entries)
        if html != index:
            index_path.write_text(html)
        if js != bundle:
            bundle_path.write_text(js)
        print(f"Synchronized the original gallery's labels and summaries for {len(entries)} academy courses.")
        return
    if any(updated):
        raise RuntimeError("Only one gallery source is adapted. Restore both before running.")

    html = change_html(index, entries)
    js = change_bundle(bundle, entries)
    index_path.write_text(html)
    bundle_path.write_text(js)
    print(f"Restored the original gallery's layout and motion with {len(entries)} academy courses.")


if __name__ == "__main__":
    main()
