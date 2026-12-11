// =============================================================================
// NOBLE ARCHITECTURE - TEXT TO READER - HTML RENDER
// =============================================================================
//
// FILE    : MiniApp__TextToReader__HtmlRender__.js
// AUTHOR  : Adam Noble - Noble Architecture
// PURPOSE : Show an HTML document (an email, a saved web page) in the article as
//           it looks, made safe first, so read-aloud can speak it
// CREATED : 11-Dec-2026
//
// DESCRIPTION:
// - The editor keeps the HTML source as typed or opened; this module turns it into
//   the article's markup each time the Read view renders, like the Markdown path.
// - Made safe with the browser's own parser: scripts, frames, forms, styles that
//   would restyle the whole app, event attributes and javascript: links are removed.
//   Inline styles stay, so an Outlook email keeps its look.
// - Hidden text (display:none, an email's preheader) is dropped so it is not read.
// - The result sits in <div class="TTR__html-document">, which the Markdown styles
//   leave alone (MarkdownStyle__.css, region HTML Documents).
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Module-Level Variables
// -----------------------------------------------------------------------------

 // Elements removed with everything inside them
 const Na__HtmlRender__RemoveSelector = [
     "script", "noscript", "style", "link", "meta", "base", "title", "template",
     "iframe", "frame", "frameset", "object", "embed", "applet", "portal",
     "form", "input", "button", "select", "textarea", "dialog",
     "audio", "video", "source", "track", "canvas", "svg", "math"
 ].join(",");

 // URL attributes checked for javascript:, vbscript: and data: (data: kept for images only)
 const Na__HtmlRender__UrlAttributes = ["href", "src", "action", "formaction", "xlink:href", "background", "poster"];

 // A document starts with a doctype or <html>, perhaps after a byte-order mark and comments
 const Na__HtmlRender__DocumentPattern = /^﻿?\s*(?:<!--[\s\S]*?-->\s*)*<(?:!doctype\s+html|html[\s>])/i;

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Internal Helpers
// -----------------------------------------------------------------------------

// FUNCTION | Whether an inline style hides its element
// ------------------------------------------------------------
function Na__HtmlRender__IsHiddenByStyle(Na__Element) {
    const Na__Style = (Na__Element.getAttribute("style") || "").toLowerCase().replace(/\s+/g, "");
    return /(?:^|;)display:none/.test(Na__Style) ||
        /(?:^|;)visibility:hidden/.test(Na__Style) ||
        /(?:^|;)mso-hide:all/.test(Na__Style);
}
// ------------------------------------------------------------


// FUNCTION | Whether a URL is safe to keep in the given attribute
// ------------------------------------------------------------
function Na__HtmlRender__IsSafeUrl(Na__Value, Na__Attribute, Na__TagName) {
    const Na__Bare = String(Na__Value || "").replace(/[\u0000- \u007F]+/g, "").toLowerCase();
    if (Na__Bare.startsWith("javascript:") || Na__Bare.startsWith("vbscript:")) return false;
    if (Na__Bare.startsWith("data:")) return Na__TagName === "img" && Na__Attribute === "src" && Na__Bare.startsWith("data:image/");
    return true;
}
// ------------------------------------------------------------


// FUNCTION | Clean one element's attributes in place
// ------------------------------------------------------------
function Na__HtmlRender__CleanAttributes(Na__Element) {
    const Na__TagName = Na__Element.tagName.toLowerCase();

    for (const Na__Attribute of [...Na__Element.attributes]) {
        const Na__Name = Na__Attribute.name.toLowerCase();
        if (Na__Name.startsWith("on") || Na__Name === "id" || Na__Name === "srcdoc" || Na__Name === "formaction") {
            Na__Element.removeAttribute(Na__Attribute.name);
            continue;
        }
        if (Na__HtmlRender__UrlAttributes.includes(Na__Name) &&
            !Na__HtmlRender__IsSafeUrl(Na__Attribute.value, Na__Name, Na__TagName)) {
            Na__Element.removeAttribute(Na__Attribute.name);
            continue;
        }
        // CSS that could fetch a script or run an old IE expression
        if (Na__Name === "style" && /expression\s*\(|javascript:|behavior\s*:|-moz-binding/i.test(Na__Attribute.value)) {
            Na__Element.removeAttribute(Na__Attribute.name);
        }
    }

    // Links open outside the reader; the app itself never navigates away
    if (Na__TagName === "a" && Na__Element.hasAttribute("href")) {
        Na__Element.setAttribute("target", "_blank");
        Na__Element.setAttribute("rel", "noopener noreferrer");
    }

    // Pictures: no referrer, decoded lazily, and an alt kept for the missing-picture box
    if (Na__TagName === "img") {
        Na__Element.setAttribute("referrerpolicy", "no-referrer");
        Na__Element.setAttribute("loading", "lazy");
        Na__Element.setAttribute("decoding", "async");
    }
}
// ------------------------------------------------------------


// FUNCTION | Remove the comments under a node (an email's build notes and Outlook conditionals)
// ------------------------------------------------------------
function Na__HtmlRender__RemoveComments(Na__Root) {
    const Na__Walker = Na__Root.ownerDocument.createTreeWalker(Na__Root, NodeFilter.SHOW_COMMENT);
    const Na__Comments = [];
    while (Na__Walker.nextNode()) Na__Comments.push(Na__Walker.currentNode);
    Na__Comments.forEach((Na__Comment) => Na__Comment.remove());
}
// ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Exports
// -----------------------------------------------------------------------------

// FUNCTION | IsHtmlFile - Whether a chosen file is an HTML document (by type or name)
// ------------------------------------------------------------
export function Na__TextToReader__IsHtmlFile(Na__File) {
    if (!Na__File) return false;
    return Na__File.type === "text/html" || /\.x?html?$/i.test(Na__File.name || "");
}
// ------------------------------------------------------------


// FUNCTION | IsHtmlDocument - Whether editor text is a whole HTML document rather than Markdown
// ------------------------------------------------------------
// Only a doctype or <html> start counts: Markdown may hold the odd HTML tag and must stay Markdown.
export function Na__TextToReader__IsHtmlDocument(Na__Text) {
    return Na__HtmlRender__DocumentPattern.test(String(Na__Text || "").slice(0, 20000));
}
// ------------------------------------------------------------


// FUNCTION | RenderHtmlDocument - Safe article markup for an HTML document
// ------------------------------------------------------------
export function Na__TextToReader__RenderHtmlDocument(Na__Text) {
    const Na__Parsed = new DOMParser().parseFromString(String(Na__Text || ""), "text/html");
    const Na__Body = Na__Parsed.body;

    Na__Body.querySelectorAll(Na__HtmlRender__RemoveSelector).forEach((Na__Node) => Na__Node.remove());
    Na__HtmlRender__RemoveComments(Na__Body);

    for (const Na__Element of [...Na__Body.querySelectorAll("*")]) {
        if (!Na__Element.isConnected) continue;
        if (Na__Element.hasAttribute("hidden") || Na__Element.getAttribute("aria-hidden") === "true" ||
            Na__HtmlRender__IsHiddenByStyle(Na__Element)) {
            Na__Element.remove();
            continue;
        }
        Na__HtmlRender__CleanAttributes(Na__Element);
    }

    // The body's own inline style and background carry over to the wrapper
    const Na__Wrapper = Na__Parsed.createElement("div");
    Na__Wrapper.className = "TTR__html-document";
    const Na__BodyStyle = Na__Body.getAttribute("style");
    if (Na__BodyStyle && !/expression\s*\(|javascript:/i.test(Na__BodyStyle)) Na__Wrapper.setAttribute("style", Na__BodyStyle);
    Na__Wrapper.append(...Na__Body.childNodes);
    return Na__Wrapper.outerHTML;
}
// ------------------------------------------------------------


// FUNCTION | InitialiseHtmlImages - A picture that will not load becomes a quiet box with its alt text
// ------------------------------------------------------------
// The alt text is drawn by CSS (::after), so read-aloud does not speak it. Pictures on a
// server that sends no cross-origin headers fail here when the browser cannot load them
// under the reader's cross-origin isolation (Safari, which lacks credentialless).
export function Na__TextToReader__InitialiseHtmlImages(Na__Article) {
    if (!Na__Article) return;
    Na__Article.addEventListener("error", (Na__Event) => {
        const Na__Image = Na__Event.target;
        if (!(Na__Image instanceof HTMLImageElement) || !Na__Image.closest(".TTR__html-document")) return;
        const Na__Box = document.createElement("span");
        Na__Box.className = "TTR__html-image-missing";
        Na__Box.dataset.alt = Na__Image.getAttribute("alt") || "Picture not available";
        const Na__Width = Number(Na__Image.getAttribute("width"));
        if (Na__Width > 0) Na__Box.style.maxWidth = `${Na__Width}px`;
        Na__Image.replaceWith(Na__Box);
    }, true);
}
// ------------------------------------------------------------

// endregion -------------------------------------------------------------------
