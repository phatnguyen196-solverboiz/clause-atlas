"""Rebuild the fictional fixtures. Set DEMO_FONT and DEMO_BOLD_FONT to Unicode TTF paths."""
import json
import os
import textwrap
from pathlib import Path
from io import BytesIO
import pypdfium2 as pdfium
from PIL import Image
from reportlab.pdfgen.canvas import Canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.utils import ImageReader

root = Path(__file__).resolve().parents[1] / "site"
samples = root / "samples"
refs = json.loads((root / "data/handbook.json").read_text(encoding="utf-8"))
for name, var, default in [("Book", "DEMO_FONT", "arial.ttf"), ("Bold", "DEMO_BOLD_FONT", "arialbd.ttf")]:
    pdfmetrics.registerFont(TTFont(name, os.environ.get(var, "C:/Windows/Fonts/" + default)))
W, H = 595, 842

def page_head(c, name, subtitle, page):
    c.setFillColorRGB(.10,.24,.20)
    c.setFont("Bold", 23)
    c.drawString(46, 776, name)
    c.setFont("Book", 11)
    c.drawString(46, 750, subtitle)
    c.line(46, 730, 550, 730)
    c.setFont("Book", 9)
    c.drawString(46, 44, "Synthetic portfolio fixture  /  Clause Atlas")
    c.drawRightString(548, 44, str(page))

def paragraph(c, content, y):
    c.setFont("Book", 11)
    line = ""
    for word in content.split():
        proposal = (line + " " + word).strip()
        if line and pdfmetrics.stringWidth(proposal, "Book", 11) > 490:
            c.drawString(46, y, line)
            y -= 19
            line = word
        else:
            line = proposal
    c.drawString(46, y, line)

c = Canvas(str(samples / "workshop-handbook.pdf"), pagesize=(W,H), invariant=True)
c.setTitle("Workshop handbook | Fictional reference collection")
for p in range(1,6):
    page_head(c, "Workshop handbook", "Fictional reference collection   /   " + ("2024.1 archive" if p == 5 else "2025.1 edition"), p)
    for i, r in enumerate(x for x in refs if x["page"] == p):
        y = 680 - i * 146
        c.setFont("Bold", 14)
        c.drawString(46, y, r["id"] + "   " + r["heading"])
        paragraph(c, r["quote"], y-26)
    c.showPage()
c.save()
pages = [
 [("Điều 1. Thử việc", "Hai bên thống nhất thời gian thử việc là 45 ngày. Quản lý ca ghi nhận kết quả vào ngày cuối của kỳ thử việc."),
  ("Điều 2. Ngày trả lương", "Tiền lương được chuyển vào ngày 28 hằng tháng theo lịch thanh toán của xưởng."),
  ("Điều 3. Giờ làm việc", "Lịch tiêu chuẩn là 40 giờ mỗi tuần. Bảng dưới đây ghi thời gian làm việc của hai ca.")],
 [("Điều 4. Làm thêm giờ", "Tổ trưởng ghi nhận yêu cầu làm thêm giờ và xác nhận của nhân viên trước khi bắt đầu tăng ca."),
  ("Điều 5. Nghỉ phép năm", "Đơn nghỉ phép ghi số ngày đề nghị. Bộ phận nhân sự cập nhật số dư phép sau khi duyệt."),
  ("Điều 6. Bàn giao thiết bị", "Khi nhận máy tính, nhân viên ghi mã tài sản và tình trạng thiết bị vào biên bản bàn giao.")]]
c = Canvas(str(samples / "workshop-contract.pdf"), pagesize=(W,H), invariant=True)
c.setTitle("Workshop employment agreement | Synthetic sample")
for p, clauses in enumerate(pages,1):
    page_head(c, "Hợp đồng lao động mẫu", "Xưởng Sao Mai   /   Hồ sơ mô phỏng SM-07", p)
    for i,(heading,body) in enumerate(clauses):
        y = 680 - i*140
        c.setFont("Bold",15)
        c.drawString(46,y,heading)
        paragraph(c,body,y-30)
    if p==1:
        for i,row in enumerate([("Ca làm","Bắt đầu","Kết thúc"),("Ca sáng","08:00","16:00"),("Ca chiều","13:00","21:00")]):
            y=310-28*i
            c.setFont("Bold" if i==0 else "Book",11)
            for x,label in zip([56,236,410], row):
                c.drawString(x,y,label)
            c.line(46,y-8,540,y-8)
    c.showPage()
c.save()
pdf = pdfium.PdfDocument(samples / "workshop-contract.pdf")
c = Canvas(str(samples / "workshop-scan.pdf"), pagesize=(W,H), invariant=True)
c.setTitle("Scanned workshop agreement | Synthetic sample")
for i, page in enumerate(pdf):
    image=page.render(scale=2).to_pil().convert("RGB").rotate(1.25 if i==0 else -0.9, Image.Resampling.BICUBIC, fillcolor="white")
    jpg=BytesIO()
    image.save(jpg,format="JPEG",quality=87)
    if i==0:
        (samples / "workshop-photo.jpg").write_bytes(jpg.getvalue())
    c.drawImage(ImageReader(jpg),0,0,W,H)
    c.showPage()
c.save()
