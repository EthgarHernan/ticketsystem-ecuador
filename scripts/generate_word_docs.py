import zipfile
from pathlib import Path
from xml.sax.saxutils import escape


CONTENT_TYPES = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
  <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>
"""

ROOT_RELS = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>
"""

DOC_RELS = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>
"""

APP_XML = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"
 xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">
  <Application>Codex</Application>
</Properties>
"""

CORE_XML = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties"
 xmlns:dc="http://purl.org/dc/elements/1.1/"
 xmlns:dcterms="http://purl.org/dc/terms/"
 xmlns:dcmitype="http://purl.org/dc/dcmitype/"
 xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <dc:title>{title}</dc:title>
  <dc:creator>Codex</dc:creator>
</cp:coreProperties>
"""

STYLES_XML = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:qFormat/>
    <w:rPr>
      <w:sz w:val="22"/>
      <w:szCs w:val="22"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Title">
    <w:name w:val="Title"/>
    <w:basedOn w:val="Normal"/>
    <w:qFormat/>
    <w:rPr>
      <w:b/>
      <w:sz w:val="32"/>
      <w:szCs w:val="32"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading1">
    <w:name w:val="heading 1"/>
    <w:basedOn w:val="Normal"/>
    <w:qFormat/>
    <w:rPr>
      <w:b/>
      <w:sz w:val="28"/>
      <w:szCs w:val="28"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading2">
    <w:name w:val="heading 2"/>
    <w:basedOn w:val="Normal"/>
    <w:qFormat/>
    <w:rPr>
      <w:b/>
      <w:sz w:val="24"/>
      <w:szCs w:val="24"/>
    </w:rPr>
  </w:style>
</w:styles>
"""


def paragraph(text, style="Normal"):
    if not text:
        return '<w:p/>'
    text = escape(text)
    return (
        '<w:p>'
        f'<w:pPr><w:pStyle w:val="{style}"/></w:pPr>'
        f'<w:r><w:t xml:space="preserve">{text}</w:t></w:r>'
        '</w:p>'
    )


def build_document(title, sections):
    parts = [paragraph(title, "Title")]
    for section_title, paragraphs in sections:
        parts.append(paragraph(section_title, "Heading1"))
        for item in paragraphs:
            if isinstance(item, tuple):
                subtitle, subparagraphs = item
                parts.append(paragraph(subtitle, "Heading2"))
                for sub in subparagraphs:
                    parts.append(paragraph(sub))
            else:
                parts.append(paragraph(item))

    body = "".join(parts)
    return f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:wpc="http://schemas.microsoft.com/office/word/2010/wordprocessingCanvas"
 xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
 xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"
 xmlns:v="urn:schemas-microsoft-com:vml"
 xmlns:wp14="http://schemas.microsoft.com/office/word/2010/wordprocessingDrawing"
 xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"
 xmlns:w10="urn:schemas-microsoft-com:office:word"
 xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
 xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml"
 xmlns:wpg="http://schemas.microsoft.com/office/word/2010/wordprocessingGroup"
 xmlns:wpi="http://schemas.microsoft.com/office/word/2010/wordprocessingInk"
 xmlns:wne="http://schemas.microsoft.com/office/word/2006/wordml"
 xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"
 mc:Ignorable="w14 wp14">
  <w:body>
    {body}
    <w:sectPr>
      <w:pgSz w:w="12240" w:h="15840"/>
      <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>
"""


def write_docx(path, title, sections):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("[Content_Types].xml", CONTENT_TYPES)
        zf.writestr("_rels/.rels", ROOT_RELS)
        zf.writestr("word/_rels/document.xml.rels", DOC_RELS)
        zf.writestr("word/styles.xml", STYLES_XML)
        zf.writestr("docProps/app.xml", APP_XML)
        zf.writestr("docProps/core.xml", CORE_XML.format(title=escape(title)))
        zf.writestr("word/document.xml", build_document(title, sections))


manual_sections = [
    ("Introduccion", [
        "Este sistema permite administrar eventos, vender boletos en linea y en ventanilla, validar accesos con QR, controlar caja, revisar transferencias, consultar facturas y gestionar usuarios.",
        "El sistema esta dividido en 5 grandes areas: Web publica, Portal del cliente, Panel administrativo, Caja o ventanilla y Scanner QR.",
    ]),
    ("Acceso Al Sistema", [
        ("Iniciar sesion", [
            "1. Ingrese a la pantalla de login.",
            "2. Escriba su correo electronico.",
            "3. Escriba su contrasena.",
            "4. Haga clic en Ingresar.",
        ]),
        ("Cambio obligatorio de contrasena", [
            "Si es el primer ingreso, escriba su contrasena actual, la nueva contrasena, su confirmacion y haga clic en Cambiar contrasena.",
        ]),
    ]),
    ("Web Publica", [
        "La pagina principal muestra eventos destacados, categorias visibles y accesos a eventos disponibles.",
        "Desde Eventos, el usuario puede buscar, filtrar y abrir el detalle de un evento.",
        "En el detalle del evento se visualiza imagen, nombre, fecha, lugar, descripcion, localidades, precios, disponibilidad y estados especiales como preventa, proximamente, venta cerrada y agotado.",
    ]),
    ("Registro De Clientes", [
        "Para crear cuenta, el cliente completa nombre, apellido, correo, telefono, tipo de identificacion, numero de identificacion, contrasena y confirmacion, luego hace clic en Crear cuenta.",
    ]),
    ("Compra De Boletos En Linea", [
        "1. Abrir el detalle del evento.",
        "2. Seleccionar cantidad por localidad.",
        "3. Hacer clic en Reservar ahora.",
        "4. Revisar resumen del pedido: evento, entradas, subtotal, fees, IVA y total.",
        "5. Elegir metodo de pago disponible: Payphone, Datafast, Deuna QR o Transferencia bancaria.",
        "6. Completar el flujo segun el metodo de pago.",
    ]),
    ("Portal Del Cliente", [
        ("Mi perfil", [
            "Permite ver datos personales, editar datos permitidos y cambiar contrasena.",
        ]),
        ("Mis ordenes", [
            "Permite ver historial de compras, numero de orden, estado y detalle de tickets y montos.",
        ]),
        ("Mis tickets", [
            "Permite ver tickets proximos y pasados, abrir QR y descargar o imprimir tickets.",
        ]),
        ("Mis facturas", [
            "Permite consultar facturas emitidas, estado SRI y descargar PDF o XML cuando esten disponibles.",
        ]),
        ("Preferencias", [
            "Permite configurar notificaciones y categorias favoritas.",
        ]),
    ]),
    ("Panel Administrativo", [
        "El dashboard muestra ventas del dia, ventas semanales, ventas mensuales, transferencias pendientes, facturas y resúmenes operativos.",
        "En Eventos se puede crear, editar, publicar, destacar y administrar eventos.",
        "En Ordenes se puede revisar el detalle, facturacion, historial y confirmar transferencias.",
        "En Transferencias se revisan comprobantes, analisis IA y decisiones de aprobacion o rechazo.",
        "En Usuarios se crean, editan, activan, desactivan y resetean credenciales de empleados.",
        "En Configuracion se administran empresa, apariencia, SRI y notificaciones.",
        "En Auditoria se revisan acciones del sistema y usuarios con filtros y requestId.",
    ]),
    ("Contabilidad", [
        "Permite revisar dashboard financiero, reporte de ventas, facturas SRI y cierres de caja.",
    ]),
    ("Caja Y Ventanilla", [
        "El cajero abre turno, realiza ventas presenciales, revisa su turno y hace el cierre con conteo fisico.",
    ]),
    ("Scanner QR", [
        "El validador apunta al QR del ticket para recibir una respuesta inmediata: Ticket valido, Ya utilizado, Cancelado o No encontrado.",
        "Si el QR no puede leerse, puede usar validacion manual.",
    ]),
    ("Buenas Practicas", [
        "No compartir contrasenas.",
        "Confirmar transferencias solo cuando el dinero haya sido recibido.",
        "Revisar siempre el estado del turno antes de vender.",
        "Validar evento, fecha y localidad antes de publicar.",
    ]),
]

test_plan_sections = [
    ("Objetivo General", [
        "Validar funcional, operativa y tecnicamente la plataforma completa de ticketing antes de uso en produccion o demo con clientes.",
    ]),
    ("Alcance", [
        "Incluye web publica, portal cliente, panel admin, contabilidad, caja, scanner QR, backend, permisos, pagos sandbox, transferencias, facturacion y auditoria.",
    ]),
    ("Ambientes De Prueba", [
        "Desarrollo local con Docker.",
        "Staging con configuracion lo mas parecida posible a produccion.",
    ]),
    ("Datos De Prueba", [
        "Usuarios por rol: SUPER_ADMIN, ADMIN, ACCOUNTING, CASHIER, VALIDATOR y CUSTOMER.",
        "Eventos futuros, eventos pasados, eventos con preventa, eventos agotados y eventos con multiples localidades.",
        "Ordenes pagadas, pendientes, awaiting transfer y canceladas.",
    ]),
    ("Casos Criticos Por Modulo", [
        ("Autenticacion y permisos", [
            "AUTH-01: Login correcto por rol. Esperado: redireccion correcta segun rol.",
            "AUTH-02: Login incorrecto. Esperado: AlertBanner con mensaje del backend.",
            "AUTH-03: Ruta protegida sin sesion. Esperado: redireccion a /login.",
        ]),
        ("Web publica", [
            "WEB-01: Home carga eventos destacados.",
            "WEB-02: Listado de eventos con filtros reales.",
            "WEB-03: Detalle de evento con localidades, disponibilidad y preventa.",
            "WEB-04: Evento pasado muestra Este evento ya finalizo.",
        ]),
        ("Checkout y pagos", [
            "PAY-01: Orden web con transferencia.",
            "PAY-02: Sandbox Payphone cambia orden a PAID.",
            "PAY-03: Sandbox Datafast cambia orden a PAID.",
            "PAY-04: Sandbox Deuna QR cambia orden a PAID.",
        ]),
        ("Portal cliente", [
            "CUS-01: Perfil carga datos reales.",
            "CUS-02: Ordenes y tickets se listan correctamente.",
            "CUS-03: Facturas no exponen documentos de otros clientes.",
        ]),
        ("Panel admin", [
            "ADM-01: Dashboard carga KPIs.",
            "ADM-02: Crear evento nuevo.",
            "ADM-03: Advertencia de posible duplicado en evento similar.",
            "ADM-04: Gestion de usuarios y configuracion.",
        ]),
        ("Caja y ventanilla", [
            "CAJ-01: Apertura de turno sin turno previo.",
            "CAJ-02: Venta cash exitosa.",
            "CAJ-03: Cierre de turno con diferencia cero y con diferencia distinta de cero.",
        ]),
        ("Scanner QR", [
            "SCN-01: Ticket valido.",
            "SCN-02: Ticket ya utilizado.",
            "SCN-03: Ticket cancelado.",
            "SCN-04: Codigo invalido.",
        ]),
        ("Contabilidad y SRI", [
            "ACC-01: Dashboard financiero.",
            "ACC-02: Lista de facturas.",
            "ACC-03: Descarga de RIDE y XML.",
        ]),
    ]),
    ("Casos De Seguridad", [
        "Validar permisos por rol en admin, accounting, cashier, scanner y customer.",
        "Validar que un cliente no vea ordenes, facturas o tickets de otros usuarios.",
        "Validar logout, expiracion de token y rutas protegidas.",
    ]),
    ("Responsive Y Mobile", [
        "Probar login, admin, orders, settings y scanner en 375px.",
        "Verificar hamburguesa, scroll horizontal de tablas y formularios a una columna.",
    ]),
    ("Criterios De Entrada Y Salida", [
        "Entrada: ambiente operativo, base coherente, usuarios de prueba creados, endpoints principales disponibles.",
        "Salida: casos criticos ejecutados, defectos bloqueantes resueltos y evidencia documentada.",
    ]),
    ("Recomendaciones De Automatizacion", [
        "Automatizar con Playwright login, navegacion por rol, flujos sandbox de pago, validacion de QR y smoke tests del portal cliente.",
    ]),
]


def main():
    root = Path(__file__).resolve().parents[1]
    docs_dir = root / "docs"
    write_docx(docs_dir / "Manual_Usuario_TicketSystem.docx", "Manual De Usuario - TicketSystem", manual_sections)
    write_docx(docs_dir / "Plan_Pruebas_TicketSystem.docx", "Plan De Pruebas - TicketSystem", test_plan_sections)
    print(docs_dir / "Manual_Usuario_TicketSystem.docx")
    print(docs_dir / "Plan_Pruebas_TicketSystem.docx")


if __name__ == "__main__":
    main()
