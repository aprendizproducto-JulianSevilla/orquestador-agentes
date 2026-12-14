package com.orquestador.reports;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;

final class PdfReportWriter {

    private static final float MARGIN = 48;
    private static final float FONT_SIZE = 11;
    private static final float LEADING = 15;

    byte[] write(ReportContent content) {
        try (PDDocument document = new PDDocument()) {
            PDType1Font font = new PDType1Font(Standard14Fonts.FontName.HELVETICA);
            PageWriter writer = new PageWriter(document, font);
            boolean first = true;
            for (String line : ReportText.lines(content)) {
                writer.write(line, first);
                first = false;
            }
            writer.close();
            ByteArrayOutputStream output = new ByteArrayOutputStream();
            document.save(output);
            return output.toByteArray();
        } catch (IOException exception) {
            throw new IllegalStateException("No se pudo generar el PDF.", exception);
        }
    }

    private static final class PageWriter {

        private final PDDocument document;
        private final PDType1Font font;
        private final float width;
        private PDPageContentStream stream;
        private float y;

        private PageWriter(PDDocument document, PDType1Font font) throws IOException {
            this.document = document;
            this.font = font;
            this.width = PDRectangle.A4.getWidth() - (MARGIN * 2);
            openPage();
        }

        private void write(String line, boolean title) throws IOException {
            float size = title ? 16 : FONT_SIZE;
            for (String wrapped : wrap(line, size)) {
                if (y < MARGIN + LEADING) {
                    openPage();
                }
                stream.beginText();
                stream.setFont(font, size);
                stream.newLineAtOffset(MARGIN, y);
                stream.showText(wrapped);
                stream.endText();
                y -= title ? 22 : LEADING;
            }
        }

        private void close() throws IOException {
            stream.close();
        }

        private void openPage() throws IOException {
            if (stream != null) {
                stream.close();
            }
            PDPage page = new PDPage(PDRectangle.A4);
            document.addPage(page);
            stream = new PDPageContentStream(document, page);
            y = page.getMediaBox().getHeight() - MARGIN;
        }

        private List<String> wrap(String line, float size) throws IOException {
            if (line.isEmpty()) {
                return List.of("");
            }
            List<String> lines = new ArrayList<>();
            String remaining = line;
            while (!remaining.isEmpty()) {
                int fit = fitting(remaining, size);
                int breakAt = fit < remaining.length() ? remaining.lastIndexOf(' ', fit) : fit;
                if (breakAt <= 0) {
                    breakAt = fit;
                }
                lines.add(remaining.substring(0, breakAt).trim());
                remaining = remaining.substring(breakAt).trim();
            }
            return lines;
        }

        private int fitting(String text, float size) throws IOException {
            int fit = text.length();
            while (fit > 1 && widthOf(text.substring(0, fit), size) > width) {
                fit--;
            }
            return fit;
        }

        private float widthOf(String text, float size) throws IOException {
            return font.getStringWidth(text) / 1000 * size;
        }
    }
}
