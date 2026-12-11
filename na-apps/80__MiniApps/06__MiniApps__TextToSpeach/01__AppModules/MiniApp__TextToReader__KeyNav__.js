// =============================================================================
// NOBLE ARCHITECTURE - TEXT TO READER - KEYBOARD NAVIGATION
// =============================================================================
//
// FILE    : MiniApp__TextToReader__KeyNav__.js
// AUTHOR  : Adam Noble - Noble Architecture
// PURPOSE : Arrow-key hotkeys in the Read view: jump read-aloud by sentence,
//           paragraph or page
// CREATED : 11-Dec-2026
//
// DESCRIPTION:
// - Left / Right    : the previous / next sentence.
// - Up / Down       : the start of the previous / next paragraph.
// - Shift+Up / Down : the start of the previous / next page. A PDF has real pages
//                     (its invisible <!-- Page n --> markers); Markdown and HTML use
//                     a screenful.
// - Jumps go through the highlight module's PlayFromWord, so they play from the
//   sentence's start, loading another section first where sections are on. With no
//   audio prepared yet the article simply scrolls to the sentence.
// - Keys are left alone in the editor, the seek bar, any open dialog, the Edit tab,
//   and with Ctrl, Alt or Cmd held.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Imports
// -----------------------------------------------------------------------------

// @delegate: ./MiniApp__TextToReader__Highlight__.js (the jump, and what counts as a paragraph)
import {
    Na__TextToReader__PlayFromWord,
    Na__Highlight__BlockSelector
} from "./MiniApp__TextToReader__Highlight__.js";

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module-Level Variables
// -----------------------------------------------------------------------------

 let Na__KeyNav__Article = null;

 // The last jump's target: quick repeated presses count on from it while the highlight
 // catches up (a section that is still loading)
 let Na__KeyNav__LastTarget = null;
 const Na__KeyNav__CatchUpMs = 2500;

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Internal Helpers
// -----------------------------------------------------------------------------

// FUNCTION | Sentences - Every spoken sentence in reading order: { id, piece, word, block }
// ------------------------------------------------------------
function Na__KeyNav__Sentences() {
    const Na__ById = new Map();
    for (const Na__Piece of Na__KeyNav__Article.querySelectorAll(".TTR__s")) {
        const Na__Id = Na__Piece.dataset.s;
        if (!Na__ById.has(Na__Id)) {
            Na__ById.set(Na__Id, {
                id    : Na__Id,
                piece : Na__Piece,
                word  : Na__Piece.querySelector(".TTR__w"),
                block : Na__Piece.closest(Na__Highlight__BlockSelector),
                text  : ""
            });
        }
        Na__ById.get(Na__Id).text += Na__Piece.textContent;
    }
    // As read-aloud does: a sentence with no letter or number is not spoken
    return [...Na__ById.values()].filter((Na__S) => Na__S.word && /[\p{L}\p{N}]/u.test(Na__S.text));
}
// ------------------------------------------------------------


// FUNCTION | CurrentIndex - The sentence being read, else the last jump, else the first on screen
// ------------------------------------------------------------
function Na__KeyNav__CurrentIndex(Na__Sentences) {
    const Na__Lit = Na__KeyNav__Article.querySelector(".TTR__s--on")?.dataset.s;
    const Na__Last = Na__KeyNav__LastTarget;
    if (Na__Last && Date.now() - Na__Last.at < Na__KeyNav__CatchUpMs && Na__Last.id !== Na__Lit) {
        const Na__Index = Na__Sentences.findIndex((Na__S) => Na__S.id === Na__Last.id);
        if (Na__Index >= 0) return Na__Index;
    }
    if (Na__Lit !== undefined) {
        const Na__Index = Na__Sentences.findIndex((Na__S) => Na__S.id === Na__Lit);
        if (Na__Index >= 0) return Na__Index;
    }
    const Na__OnScreen = Na__Sentences.findIndex((Na__S) => Na__S.piece.getBoundingClientRect().bottom > 0);
    return Na__OnScreen < 0 ? 0 : Na__OnScreen;
}
// ------------------------------------------------------------


// FUNCTION | ParagraphTarget - Start of the next (+1) or previous (-1) paragraph
// ------------------------------------------------------------
function Na__KeyNav__ParagraphTarget(Na__Sentences, Na__Index, Na__Step) {
    const Na__StartOf = (Na__I) => {
        let Na__Start = Na__I;
        while (Na__Start > 0 && Na__Sentences[Na__Start - 1].block === Na__Sentences[Na__I].block) Na__Start--;
        return Na__Start;
    };
    if (Na__Step > 0) {
        let Na__I = Na__Index;
        while (Na__I < Na__Sentences.length - 1 && Na__Sentences[Na__I].block === Na__Sentences[Na__Index].block) Na__I++;
        return Na__Sentences[Na__I].block === Na__Sentences[Na__Index].block ? Na__Index : Na__I;
    }
    const Na__Here = Na__StartOf(Na__Index);
    return Na__Here === 0 ? 0 : Na__StartOf(Na__Here - 1);
}
// ------------------------------------------------------------


// FUNCTION | PdfPageStarts - Index of each PDF page's first sentence, from its <!-- Page n --> marker
// ------------------------------------------------------------
function Na__KeyNav__PdfPageStarts(Na__Sentences) {
    const Na__Walker = document.createTreeWalker(Na__KeyNav__Article, NodeFilter.SHOW_COMMENT);
    const Na__Starts = [];
    let Na__From = 0;
    while (Na__Walker.nextNode()) {
        const Na__Marker = Na__Walker.currentNode;
        if (!/^\s*Page \d+/.test(Na__Marker.nodeValue)) continue;
        while (Na__From < Na__Sentences.length &&
            !(Na__Marker.compareDocumentPosition(Na__Sentences[Na__From].piece) & Node.DOCUMENT_POSITION_FOLLOWING)) Na__From++;
        if (Na__From < Na__Sentences.length && Na__Starts.at(-1) !== Na__From) Na__Starts.push(Na__From);
    }
    return Na__Starts;
}
// ------------------------------------------------------------


// FUNCTION | PageTarget - First sentence of the next (+1) or previous (-1) page
// ------------------------------------------------------------
function Na__KeyNav__PageTarget(Na__Sentences, Na__Index, Na__Step) {
    const Na__Starts = Na__KeyNav__PdfPageStarts(Na__Sentences);
    if (Na__Starts.length > 1) {
        let Na__Page = 0;
        while (Na__Page + 1 < Na__Starts.length && Na__Starts[Na__Page + 1] <= Na__Index) Na__Page++;
        if (Na__Step > 0) return Na__Page + 1 < Na__Starts.length ? Na__Starts[Na__Page + 1] : Na__Index;
        // Back: the start of this page if past it, else the page before
        if (Na__Index > Na__Starts[Na__Page]) return Na__Starts[Na__Page];
        return Na__Starts[Math.max(0, Na__Page - 1)];
    }

    // No pages (Markdown, HTML): a screenful, measured from the current sentence
    const Na__Screen = Math.max(200, window.innerHeight * 0.85);
    const Na__Top = Na__Sentences[Na__Index].piece.getBoundingClientRect().top;
    if (Na__Step > 0) {
        const Na__Found = Na__Sentences.findIndex((Na__S, Na__I) => Na__I > Na__Index &&
            Na__S.piece.getBoundingClientRect().top >= Na__Top + Na__Screen);
        return Na__Found < 0 ? Na__Sentences.length - 1 : Na__Found;
    }
    const Na__Found = Na__Sentences.findIndex((Na__S) => Na__S.piece.getBoundingClientRect().top >= Na__Top - Na__Screen);
    return Math.min(Na__Index, Na__Found < 0 ? 0 : Na__Found);
}
// ------------------------------------------------------------


// FUNCTION | Jump - Play from the target sentence, or scroll to it when nothing is prepared
// ------------------------------------------------------------
function Na__KeyNav__Jump(Na__Sentence) {
    Na__KeyNav__LastTarget = { id: Na__Sentence.id, at: Date.now() };
    if (!Na__TextToReader__PlayFromWord(Na__Sentence.word)) {
        Na__Sentence.piece.scrollIntoView({ block: "center", behavior: "smooth" });
    }
}
// ------------------------------------------------------------


// FUNCTION | IgnoreKey - Keys that belong to something else
// ------------------------------------------------------------
function Na__KeyNav__IgnoreKey(Na__Event) {
    if (Na__Event.defaultPrevented || Na__Event.ctrlKey || Na__Event.altKey || Na__Event.metaKey) return true;
    if (document.body.dataset.ttrMode !== "read") return true;
    if (document.querySelector("dialog[open]")) return true;
    const Na__Target = Na__Event.target;
    if (Na__Target instanceof Element &&
        Na__Target.closest("input, textarea, select, [contenteditable=''], [contenteditable='true'], [role='slider'], [role='menu']")) return true;
    return false;
}
// ------------------------------------------------------------


// FUNCTION | HandleKey - Arrow keys to sentence, paragraph and page jumps
// ------------------------------------------------------------
function Na__KeyNav__HandleKey(Na__Event) {
    const Na__Key = Na__Event.key;
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(Na__Key)) return;
    if (Na__KeyNav__IgnoreKey(Na__Event)) return;
    if (Na__Event.shiftKey && (Na__Key === "ArrowLeft" || Na__Key === "ArrowRight")) return;   // Shift+Left/Right: selection

    const Na__Sentences = Na__KeyNav__Sentences();
    if (!Na__Sentences.length) return;
    Na__Event.preventDefault();   // The arrows jump the reading, not scroll the page

    const Na__Index = Na__KeyNav__CurrentIndex(Na__Sentences);
    let Na__Target = Na__Index;
    if (Na__Key === "ArrowRight") Na__Target = Math.min(Na__Sentences.length - 1, Na__Index + 1);
    else if (Na__Key === "ArrowLeft") Na__Target = Math.max(0, Na__Index - 1);
    else if (Na__Event.shiftKey) Na__Target = Na__KeyNav__PageTarget(Na__Sentences, Na__Index, Na__Key === "ArrowDown" ? 1 : -1);
    else Na__Target = Na__KeyNav__ParagraphTarget(Na__Sentences, Na__Index, Na__Key === "ArrowDown" ? 1 : -1);

    Na__KeyNav__Jump(Na__Sentences[Na__Target]);
}
// ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Exports
// -----------------------------------------------------------------------------

// FUNCTION | InitialiseKeyNav - Listen for the arrow-key hotkeys on the given article
// ------------------------------------------------------------
export function Na__TextToReader__InitialiseKeyNav(Na__Article) {
    if (!Na__Article) return;
    Na__KeyNav__Article = Na__Article;
    document.addEventListener("keydown", Na__KeyNav__HandleKey);
}
// ------------------------------------------------------------

// endregion -------------------------------------------------------------------
