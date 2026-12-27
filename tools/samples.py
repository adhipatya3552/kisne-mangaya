"""Produce fictional, printable shipment test pairs. No real order data."""
from pathlib import Path
from reportlab.pdfgen import canvas
from reportlab.graphics.barcode.code128 import Code128
import pymupdf as pdf
p = Path(__file__).resolve().parents[1] / 'public' / 'samples'
p.mkdir(exist_ok=True,parents=True)
c=canvas.Canvas(str(p/'print.pdf'),pagesize=(540,360),invariant=True)
def text(x,y,s,size=16,bold=False):
    c.setFont('Helvetica-Bold' if bold else 'Helvetica',size)
    c.drawString(x,360-y,s)
for i,(awb,amount) in enumerate([('7294815639',699),('5248612793',899),('6478392156',0),('7294815638',699),('',699),('7294815639',899)]):
    for label in ([False,True] if i<3 else [True]):
        name=('label' if label else 'order')+str(i+1)
        c.setFillColorRGB(*((.09,.11,.16) if label else (.09,.22,.75)))
        text(36,48,'NORTH   /   PARCEL' if label else 'Blue Cart    /    Dispatch note',21,True)
        text(401,46,'DEMO ONLY',13,True)
        c.setLineWidth(1);c.line(36,295,504,295)
        c.setFillColorRGB(.06,.08,.12)
        if label:
            text(38,110,'AWB:  '+(awb or '[damaged]'),23,True)
            text(38,161,('COD: Rs. '+str(amount)+'.00') if amount else 'Payment: PREPAID',21,True)
            text(38,207,'Invoice value: Rs. '+str(amount or 499)+'.00')
            if awb:
                bar=Code128(awb,barWidth=3.2,barHeight=65,quiet=True)
                bar.drawOn(c,(540-bar.width)/2,44)
            else:
                c.setFillColorRGB(.72,.73,.72);c.rect(100,45,340,65,stroke=0,fill=1)
        else:
            text(38,113,'Your parcel has shipped',24,True)
            text(38,165,'Tracking ID: '+awb,20)
            text(38,210,'Payment mode: '+('COD' if amount else 'Prepaid'),20)
            text(38,254,'Order amount: Rs. '+str(amount or 499)+'.00',20)
            c.line(38,82,504,82)
            text(38,320,'One package     /     North Parcel',15)
        c.showPage()
c.save()
doc=pdf.open(p/'print.pdf')
for page,name in zip(doc, ['order1','label1','order2','label2','order3','label3','label4','label5','label6']):
    page.get_pixmap(matrix=pdf.Matrix(2.4,2.4)).save(p/(name+'.png'))
