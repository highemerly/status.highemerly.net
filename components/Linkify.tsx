/** URL に使える文字だけを拾う。直後に続く日本語や全角の句読点は含めない */
const URL_PATTERN = /(https?:\/\/[\w\-.~:/?#[\]@!$&'()*+,;=%]+)/g;

/** 文末の記号と、対応する開きの無い閉じ括弧は URL に含めない */
function trimUrl(raw: string): string {
  let url = raw;
  for (;;) {
    const last = url.slice(-1);
    if (/[.,;:!?'\]]/.test(last)) url = url.slice(0, -1);
    else if (last === ')' && url.split(')').length > url.split('(').length) url = url.slice(0, -1);
    else return url;
  }
}

/** 文中の http(s) の URL をリンクにする */
export function Linkify({ text }: { text: string }) {
  // キャプチャ付きの split なので、奇数番目が URL になる
  return text.split(URL_PATTERN).map((part, i) => {
    if (i % 2 === 0) return part;
    const url = trimUrl(part);
    return (
      <span key={i}>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="break-words text-accent hover:underline"
        >
          {url}
        </a>
        {part.slice(url.length)}
      </span>
    );
  });
}
