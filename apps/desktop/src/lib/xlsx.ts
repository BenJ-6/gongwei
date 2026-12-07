import type { Row } from "write-excel-file/browser";
import { isTauri } from "./env";

export interface XlsxSheet {
  /** 工作表名，非法字符会被替换并截断到 31 个字符。 */
  name: string;
  /** 第一行为表头，其余为数据行；单元格可带样式（加粗、底色、换行等）。 */
  rows: Row[];
  /** 各列宽度（字符数），与列一一对应。 */
  widths?: number[];
}

/** Excel 单元格的文本上限，超出会被截断，避免文件损坏。 */
export const MAX_CELL_LENGTH = 32_000;

function safeSheetName(value: string): string {
  const cleaned = value.replace(/[:\\/?*\[\]]/g, " ").trim();
  return cleaned.slice(0, 31) || "Sheet1";
}

function safeFileName(value: string): string {
  const cleaned = value.replace(/[\\/:*?"<>|]/g, "-").trim().slice(0, 120);
  return cleaned.endsWith(".xlsx") ? cleaned : `${cleaned}.xlsx`;
}

/**
 * 生成 xlsx 文件并保存：桌面端弹系统保存对话框，浏览器预览时直接下载。
 * 用户取消保存时返回 false。
 */
export async function saveXlsx(fileName: string, sheet: XlsxSheet): Promise<boolean> {
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  const blob = await writeXlsxFile(
    sheet.rows,
    {
      sheet: safeSheetName(sheet.name),
      columns: sheet.widths?.map((width) => ({ width })),
    },
    { fontSize: 11 },
  ).toBlob();
  const target = safeFileName(fileName);

  if (isTauri) {
    const [{ save }, { writeFile }] = await Promise.all([
      import("@tauri-apps/plugin-dialog"),
      import("@tauri-apps/plugin-fs"),
    ]);
    const path = await save({
      title: "导出为 Excel",
      defaultPath: target,
      filters: [{ name: "Excel 工作簿", extensions: ["xlsx"] }],
    });
    if (!path) return false;
    const targetPath = path.toLowerCase().endsWith(".xlsx") ? path : `${path}.xlsx`;
    await writeFile(targetPath, new Uint8Array(await blob.arrayBuffer()));
    return true;
  }

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = target;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
