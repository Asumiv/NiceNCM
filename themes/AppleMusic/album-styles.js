const appleAlbumStyles = `
.record .hero{--art-size:clamp(110px,22.35vw,42vh);align-items:center}
.record .hero .cover,.record .hero .halo{width:var(--art-size);height:var(--art-size)}
.record .hero .by{display:inline-block;max-width:100%;vertical-align:middle}
.record .hero .by:hover{background:none;text-decoration:underline}
.record .actions [data-album-menu]{width:2.4em;border-radius:50%;color:var(--accent)}
.record .row.selected{border-radius:.35em;background:#fa123e11}
.record .album-notes{margin:1.6em 0 0 4em;color:var(--sub);font-size:.9em;line-height:1.55}
@media(max-width:660px){.record .hero{--art-size:115px}}
.record dialog.popup{position:fixed;margin:0;min-width:188px;max-width:min(330px,90vw);font-size:14px;border-radius:9px;padding:5px;box-shadow:0 8px 34px #0003}
.record dialog.popup::backdrop{background:none}
.record dialog.popup button{font:inherit;padding:7px 11px;background:none;color:inherit;width:100%;height:auto}
.record dialog.popup button:hover{background:var(--soft)}
.record dialog.popup strong{padding:8px 11px}
.record dialog.article{width:min(580px,90vw);font-size:15px;line-height:1.65;padding:0;overflow:hidden}
.record .article .article-head{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:14px 20px;border-bottom:1px solid var(--line)}
.record .article .article-head button{width:auto;color:var(--accent);flex:none}
.record .article p{white-space:pre-line;max-height:58vh;overflow:auto;overflow-wrap:anywhere;user-select:text;padding:18px 22px 26px}
.record:not(.immersive) footer #now:focus:not(:focus-visible){outline:none}
.record:not(.immersive) footer #now:focus-visible{outline-offset:-2px}
`;
