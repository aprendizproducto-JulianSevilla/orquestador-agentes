/**
 * Renderiza un fragmento breve de Markdown dentro de una burbuja de chat.
 * Encabezados, listas y tablas siguen siendo elementos. Las citas de archivo quedan fuera de este bloque.
 * El texto no se inserta como HTML, así un mensaje no puede añadir marcado propio.
 *
 * @param {{ text: string }} props Contenido del mensaje del agente.
 * @returns {import("react").JSX.Element} Bloques estructurados.
 */
export function ChatMarkdown({ text }) {
  const blocks = blocksFrom(String(text || ""));
  return (
    <div className="chat-markdown">
      {blocks.map((block, index) => renderBlock(block, index))}
    </div>
  );
}

function renderBlock(block, index) {
  if (block.type === "heading") {
    return <h3 key={index}>{block.text}</h3>;
  }
  if (block.type === "list") {
    return <ul key={index}>{block.items.map((item) => <li key={item}>{item}</li>)}</ul>;
  }
  if (block.type === "table") {
    return (
      <table key={index}>
        <thead>
          <tr>{block.headers.map((cell) => <th key={cell}>{cell}</th>)}</tr>
        </thead>
        <tbody>
          {block.rows.map((row) => (
            <tr key={row.join("|")}>{row.map((cell) => <td key={cell}>{cell}</td>)}</tr>
          ))}
        </tbody>
      </table>
    );
  }
  return <p key={index}>{block.text}</p>;
}

function blocksFrom(text) {
  const blocks = [];
  const lines = text.replaceAll("\r\n", "\n").split("\n");
  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    if (line.trim() === "") {
      index += 1;
      continue;
    }
    if (line.startsWith("## ")) {
      blocks.push({ type: "heading", text: line.slice(3).trim() });
      index += 1;
      continue;
    }
    if (line.trim().startsWith("|")) {
      const table = readTable(lines, index);
      blocks.push(table.block);
      index = table.next;
      continue;
    }
    if (/^[-*] /.test(line.trim())) {
      const items = [];
      while (index < lines.length && /^[-*] /.test(lines[index].trim())) {
        items.push(lines[index].trim().slice(2));
        index += 1;
      }
      blocks.push({ type: "list", items });
      continue;
    }
    const paragraph = [];
    while (index < lines.length && lines[index].trim() !== "" && !lines[index].startsWith("## ") && !lines[index].trim().startsWith("|") && !/^[-*] /.test(lines[index].trim())) {
      paragraph.push(lines[index].trim());
      index += 1;
    }
    blocks.push({ type: "paragraph", text: paragraph.join(" ") });
  }
  return blocks;
}

function readTable(lines, start) {
  const raw = [];
  let index = start;
  while (index < lines.length && lines[index].trim().startsWith("|")) {
    raw.push(splitRow(lines[index]));
    index += 1;
  }
  const headers = raw[0] || [];
  const rows = raw.slice(1).filter((row) => !row.every((cell) => /^-+$/.test(cell)));
  return { next: index, block: { type: "table", headers, rows } };
}

function splitRow(line) {
  return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim());
}
