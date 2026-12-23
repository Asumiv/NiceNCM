const appleAlbumStyles = `
.record .hero{--art-size:clamp(150px,18.5vw,236px);align-items:flex-end}
.record .hero .cover,.record .hero .halo{width:var(--art-size);height:var(--art-size)}
.record .hero .by{display:inline-block;max-width:100%;vertical-align:middle}
.record .hero .by:hover{background:none;text-decoration:underline;color:var(--ink)}
.record .actions [data-album-menu]{min-width:0;width:36px;height:36px;padding:0;border-radius:50%;color:var(--secondary-ink)}
.record .row:first-of-type{border-top:1px solid var(--line)}
.record .row.selected{background:rgba(0,0,0,.06);border-radius:7px;border-bottom-color:transparent}
.am.dark.record .row.selected{background:rgba(255,255,255,.1)}
.record .album-notes{margin:20px 0 0 46px;color:var(--sub);font-size:12px;line-height:1.65;letter-spacing:.005em}
@media(max-width:660px){.record .hero{--art-size:120px;align-items:center}.record .album-notes{margin-left:8px}}
.record:not(.immersive) footer #now:focus:not(:focus-visible){outline:none}
.record:not(.immersive) footer #now:focus-visible{outline-offset:-2px}
`;
