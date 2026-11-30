import unittest

import fitz
from fastapi import HTTPException

from main import MAX_PDF_BYTES, extract_pdf_text


class PdfTextExtractionTests(unittest.TestCase):
    def make_pdf(self, text):
        doc = fitz.open()
        page = doc.new_page()
        if text:
            page.insert_text((72, 72), text)
        data = doc.tobytes()
        doc.close()
        return data

    def test_extracts_readable_text_from_pdf(self):
        text = extract_pdf_text(self.make_pdf("CrossExam PDF text"), "paper.PDF")
        self.assertIn("CrossExam PDF text", text)

    def test_rejects_non_pdf_extension(self):
        with self.assertRaises(HTTPException) as error:
            extract_pdf_text(b"%PDF-1.7", "paper.txt")
        self.assertEqual(error.exception.status_code, 400)

    def test_rejects_malformed_pdf(self):
        with self.assertRaises(HTTPException) as error:
            extract_pdf_text(b"%PDF-1.7\nnot a document", "paper.pdf")
        self.assertEqual(error.exception.status_code, 400)

    def test_rejects_oversized_pdf(self):
        with self.assertRaises(HTTPException) as error:
            extract_pdf_text(b"%PDF-" + b"x" * MAX_PDF_BYTES, "paper.pdf")
        self.assertEqual(error.exception.status_code, 413)

    def test_rejects_pdf_without_extractable_text(self):
        with self.assertRaises(HTTPException) as error:
            extract_pdf_text(self.make_pdf(""), "empty.pdf")
        self.assertEqual(error.exception.status_code, 400)


if __name__ == "__main__":
    unittest.main()
