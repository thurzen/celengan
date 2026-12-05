// Languages: Indonesian is the source text; others are translated on the fly.
// A MutationObserver swaps visible text (and placeholders / labels) for the chosen language,
// so every screen is covered without threading a translate call through each component.
import { Check } from 'lucide-react';
import { useStore } from './store.jsx';
import { PageHeader } from './ui.jsx';

export const LANGS = {
  id: { name: 'Bahasa Indonesia', flag: '🇮🇩', i: -1 },
  en: { name: 'English', flag: '🇬🇧', i: 0 },
  zh: { name: '中文', flag: '🇨🇳', i: 1 },
  ja: { name: '日本語', flag: '🇯🇵', i: 2 },
  es: { name: 'Español', flag: '🇪🇸', i: 3 },
};

// source → [en, zh, ja, es]
const D = {
  // navigation & common
  'Beranda': ['Home', '首页', 'ホーム', 'Inicio'],
  'Kartu': ['Cards', '卡片', 'カード', 'Tarjetas'],
  'Statistik': ['Stats', '统计', '統計', 'Estadísticas'],
  'Tagihan': ['Bills', '账单', '請求', 'Facturas'],
  'Kekayaan': ['Net worth', '净资产', '純資産', 'Patrimonio'],
  'Pengaturan': ['Settings', '设置', '設定', 'Ajustes'],
  'Simpan': ['Save', '保存', '保存', 'Guardar'],
  'Batal': ['Cancel', '取消', 'キャンセル', 'Cancelar'],
  'Hapus': ['Delete', '删除', '削除', 'Eliminar'],
  'Ubah': ['Edit', '编辑', '編集', 'Editar'],
  'Tutup': ['Close', '关闭', '閉じる', 'Cerrar'],
  'Kembali': ['Back', '返回', '戻る', 'Atrás'],
  'Tambah': ['Add', '添加', '追加', 'Añadir'],
  'Baru': ['New', '新建', '新規', 'Nuevo'],
  'Semua': ['All', '全部', 'すべて', 'Todo'],
  'Lainnya': ['Other', '其他', 'その他', 'Otros'],
  'Total': ['Total', '总计', '合計', 'Total'],
  'Nanti': ['Later', '稍后', '後で', 'Luego'],
  'Mulai': ['Start', '开始', '始める', 'Empezar'],
  'Lewati': ['Skip', '跳过', 'スキップ', 'Omitir'],
  'Lanjut': ['Next', '下一步', '次へ', 'Siguiente'],
  'Lanjutkan': ['Continue', '继续', '続ける', 'Continuar'],
  'Pulihkan': ['Restore', '恢复', '復元', 'Restaurar'],
  'Salin': ['Copy', '复制', 'コピー', 'Copiar'],
  'Nama': ['Name', '名称', '名前', 'Nombre'],
  'Nominal': ['Amount', '金额', '金額', 'Importe'],
  'Catatan': ['Note', '备注', 'メモ', 'Nota'],
  'Catatan (opsional)': ['Note (optional)', '备注（可选）', 'メモ（任意）', 'Nota (opcional)'],
  'Opsional': ['Optional', '可选', '任意', 'Opcional'],
  'Ikon': ['Icon', '图标', 'アイコン', 'Icono'],
  'Warna': ['Colour', '颜色', '色', 'Color'],
  'Kategori': ['Category', '类别', 'カテゴリ', 'Categoría'],
  'Tersimpan': ['Saved', '已保存', '保存しました', 'Guardado'],
  'Hari ini': ['Today', '今天', '今日', 'Hoy'],
  'Kemarin': ['Yesterday', '昨天', '昨日', 'Ayer'],
  'Besok': ['Tomorrow', '明天', '明日', 'Mañana'],
  'Minggu': ['Week', '周', '週', 'Semana'],
  'Bulan': ['Month', '月', '月', 'Mes'],
  'Kuartal': ['Quarter', '季度', '四半期', 'Trimestre'],
  'Tahun': ['Year', '年', '年', 'Año'],
  'Bulanan': ['Monthly', '每月', '毎月', 'Mensual'],
  'Tahunan': ['Yearly', '每年', '毎年', 'Anual'],
  'Siklus gaji': ['Pay cycle', '工资周期', '給料サイクル', 'Ciclo de pago'],
  'Keluar': ['Expense', '支出', '支出', 'Gasto'],
  'Masuk': ['Income', '收入', '収入', 'Ingreso'],
  'Transfer': ['Transfer', '转账', '振替', 'Transferencia'],
  'Pemasukan': ['Income', '收入', '収入', 'Ingresos'],
  'Pengeluaran': ['Spending', '支出', '支出', 'Gastos'],
  'Anggaran': ['Budget', '预算', '予算', 'Presupuesto'],
  'Target': ['Goals', '目标', '目標', 'Metas'],
  'Aset': ['Assets', '资产', '資産', 'Activos'],
  'Utang': ['Debts', '负债', '負債', 'Deudas'],
  'Saldo': ['Balance', '余额', '残高', 'Saldo'],
  'Transaksi': ['Transactions', '交易', '取引', 'Transacciones'],
  'Debit': ['Debit', '借记', 'デビット', 'Débito'],
  'Kredit': ['Credit', '信用卡', 'クレジット', 'Crédito'],
  'E-Wallet': ['E-wallet', '电子钱包', '電子マネー', 'Billetera'],
  'Tunai': ['Cash', '现金', '現金', 'Efectivo'],
  'Bank': ['Bank', '银行', '銀行', 'Banco'],
  'Kartu Kredit': ['Credit card', '信用卡', 'クレジットカード', 'Tarjeta de crédito'],
  'Kartu kredit': ['Credit card', '信用卡', 'クレジットカード', 'Tarjeta de crédito'],
  'Menu': ['Menu', '菜单', 'メニュー', 'Menú'],
  'Contoh': ['Sample', '示例', 'サンプル', 'Ejemplo'],
  'Pribadi': ['Personal', '个人', '個人', 'Personal'],
  'Bisnis': ['Business', '商业', 'ビジネス', 'Negocio'],
  'Keluarga': ['Family', '家庭', '家族', 'Familia'],
  'Sedikit': ['Less', '少', '少', 'Menos'],
  'Banyak': ['More', '多', '多', 'Más'],
  // home
  'Kekayaan bersih': ['Net worth', '净资产', '純資産', 'Patrimonio neto'],
  'Sisa anggaran siklus ini': ['Budget left this cycle', '本周期剩余预算', '今サイクルの残り予算', 'Presupuesto restante'],
  'Pengeluaran siklus ini': ['Spent this cycle', '本周期支出', '今サイクルの支出', 'Gastado este ciclo'],
  'Atur anggaran →': ['Set a budget →', '设置预算 →', '予算を設定 →', 'Fijar presupuesto →'],
  'Segera jatuh tempo': ['Due soon', '即将到期', 'まもなく期日', 'Vence pronto'],
  'Transaksi terakhir': ['Recent transactions', '最近交易', '最近の取引', 'Movimientos recientes'],
  'Semua transaksi': ['All transactions', '所有交易', 'すべての取引', 'Todas las transacciones'],
  'Selamat pagi': ['Good morning', '早上好', 'おはよう', 'Buenos días'],
  'Selamat siang': ['Good afternoon', '下午好', 'こんにちは', 'Buenas tardes'],
  'Selamat sore': ['Good afternoon', '下午好', 'こんにちは', 'Buenas tardes'],
  'Selamat malam': ['Good evening', '晚上好', 'こんばんは', 'Buenas noches'],
  'Mulai dari kartu': ['Start with a card', '从卡片开始', 'カードから始める', 'Empieza con una tarjeta'],
  'Ke tab Kartu': ['Go to Cards', '前往卡片', 'カードへ', 'Ir a Tarjetas'],
  'Belum ada transaksi': ['No transactions yet', '暂无交易', '取引はまだありません', 'Aún no hay movimientos'],
  'Tekan tombol + untuk mencatat.': ['Tap + to log one.', '点击 + 记录。', '＋をタップして記録。', 'Toca + para registrar.'],
  'Kamu sedang melihat': ['You are viewing', '你正在查看', '表示中：', 'Estás viendo'],
  'data contoh': ['sample data', '示例数据', 'サンプルデータ', 'datos de ejemplo'],
  'Keluar demo': ['Exit demo', '退出演示', 'デモ終了', 'Salir de demo'],
  'Backup sekarang': ['Back up now', '立即备份', '今すぐバックアップ', 'Copiar ahora'],
  'Datamu belum pernah di-backup': ['Your data has never been backed up', '数据从未备份', 'まだバックアップがありません', 'Nunca has hecho copia'],
  'Simpan salinan terenkripsi ke Drive / OneDrive biar aman kalau HP hilang.': ['Keep an encrypted copy in Drive / OneDrive in case you lose your phone.', '将加密副本保存到 Drive / OneDrive，以防手机丢失。', '端末紛失に備えて暗号化コピーを Drive / OneDrive に保存。', 'Guarda una copia cifrada en Drive / OneDrive por si pierdes el móvil.'],
  // cards
  'Saldo semua akun': ['All accounts balance', '所有账户余额', '全口座の残高', 'Saldo de todas las cuentas'],
  'Total saldo': ['Total balance', '总余额', '合計残高', 'Saldo total'],
  'Tagihan kartu kredit': ['Credit card bills', '信用卡账单', 'カード請求', 'Deuda de tarjetas'],
  'Sisa limit': ['Remaining limit', '剩余额度', '残り利用枠', 'Límite disponible'],
  'Tagihan berjalan': ['Current balance', '当前账单', '現在の請求', 'Saldo actual'],
  'Bayar tagihan': ['Pay bill', '还款', '支払う', 'Pagar'],
  'Catat': ['Log', '记录', '記録', 'Registrar'],
  'Catat transaksi': ['Log transaction', '记录交易', '取引を記録', 'Registrar movimiento'],
  'Tambah kartu': ['Add card', '添加卡片', 'カードを追加', 'Añadir tarjeta'],
  'Tambah akun': ['Add account', '添加账户', '口座を追加', 'Añadir cuenta'],
  'Akun baru': ['New account', '新账户', '新しい口座', 'Nueva cuenta'],
  'Ubah akun': ['Edit account', '编辑账户', '口座を編集', 'Editar cuenta'],
  'Bank / penyedia': ['Bank / provider', '银行 / 机构', '銀行 / 事業者', 'Banco / proveedor'],
  '4 digit terakhir': ['Last 4 digits', '后 4 位', '下4桁', 'Últimos 4 dígitos'],
  'Untuk mengenali SMS bank': ['Used to match bank texts', '用于识别银行短信', '銀行SMSの照合用', 'Para reconocer SMS del banco'],
  'Mata uang': ['Currency', '货币', '通貨', 'Moneda'],
  'Saldo awal': ['Opening balance', '初始余额', '初期残高', 'Saldo inicial'],
  'Saldo saat ini': ['Current balance', '当前余额', '現在の残高', 'Saldo actual'],
  'Pemakaian saat ini': ['Current usage', '当前已用', '現在の利用額', 'Uso actual'],
  'Limit kartu': ['Card limit', '信用额度', '利用限度額', 'Límite'],
  'Tanggal cetak tagihan': ['Statement day', '账单日', '締め日', 'Día de corte'],
  'Tanggal jatuh tempo': ['Due day', '到期日', '支払期日', 'Día de pago'],
  'Desain kartu': ['Card design', '卡面设计', 'カードデザイン', 'Diseño'],
  'Kartu bank': ['Bank cards', '银行卡', '銀行カード', 'Tarjetas bancarias'],
  'Desain Celengan': ['Celengan designs', 'Celengan 设计', 'Celengan デザイン', 'Diseños Celengan'],
  'Pakai kartu aslimu': ['Use your real card', '使用你的真实卡片', '実物のカードを使う', 'Usa tu tarjeta real'],
  'Foto kartu': ['Take photo', '拍照', '撮影', 'Hacer foto'],
  'Dari galeri': ['From gallery', '从相册', 'ギャラリーから', 'De la galería'],
  'Foto sendiri': ['Own photo', '自己的照片', '自分の写真', 'Foto propia'],
  'Nomor kartu': ['Card number', '卡号', 'カード番号', 'Número de tarjeta'],
  'Arsipkan': ['Archive', '归档', 'アーカイブ', 'Archivar'],
  'Sesuaikan foto kartu': ['Adjust card photo', '调整卡片照片', 'カード写真を調整', 'Ajustar foto'],
  'Pakai foto ini': ['Use this photo', '使用此照片', 'この写真を使う', 'Usar esta foto'],
  'Samarkan area nomor kartu': ['Blur the card number area', '模糊卡号区域', 'カード番号部分をぼかす', 'Difuminar el número'],
  // add txn
  'Bayar pakai': ['Pay with', '支付方式', '支払い方法', 'Pagar con'],
  'Masuk ke': ['Into', '存入', '入金先', 'A la cuenta'],
  'Dari': ['From', '从', 'から', 'De'],
  'Ke': ['To', '到', 'へ', 'A'],
  'Baca teks': ['Read text', '读取文本', 'テキストを読む', 'Leer texto'],
  'Simpan perubahan': ['Save changes', '保存更改', '変更を保存', 'Guardar cambios'],
  'Masukkan nominal dulu': ['Enter an amount first', '请先输入金额', '先に金額を入力', 'Introduce un importe'],
  'Terisi dari teks bank ✓': ['Filled from bank text ✓', '已从银行文本填写 ✓', '銀行テキストから入力 ✓', 'Rellenado del texto ✓'],
  // stats & budget
  'Rata-rata': ['Average', '平均', '平均', 'Promedio'],
  'vs lalu': ['vs last', '对比上期', '前期比', 'vs anterior'],
  'Peta pengeluaran': ['Spending heatmap', '支出热力图', '支出ヒートマップ', 'Mapa de gastos'],
  '6 bulan terakhir': ['Last 6 months', '近 6 个月', '過去6か月', 'Últimos 6 meses'],
  'rata-rata': ['average', '平均', '平均', 'promedio'],
  'Sisa untuk dibelanjakan': ['Left to spend', '剩余可用', '残り使える額', 'Disponible'],
  'Aman dibelanjakan': ['Safe to spend', '可安全花费', '安全に使える', 'Gasto seguro'],
  'Terpakai': ['Spent', '已用', '使用済み', 'Gastado'],
  'Di luar anggaran': ['Outside budget', '预算外', '予算外', 'Fuera de presupuesto'],
  'Belum dianggarkan': ['Not budgeted', '未设预算', '予算未設定', 'Sin presupuesto'],
  '+ Atur': ['+ Set', '+ 设置', '+ 設定', '+ Fijar'],
  'Sesuai jalur': ['On pace', '进度正常', '順調', 'En ritmo'],
  'Agak cepat': ['A bit fast', '稍快', 'やや早い', 'Algo rápido'],
  'Terlalu cepat': ['Too fast', '太快', '早すぎ', 'Demasiado rápido'],
  'Lewat batas': ['Over budget', '超预算', '予算超過', 'Excedido'],
  'Belum ada anggaran': ['No budget yet', '暂无预算', '予算はまだありません', 'Sin presupuesto aún'],
  'Batas per siklus': ['Limit per cycle', '每周期限额', 'サイクルごとの上限', 'Límite por ciclo'],
  // bills
  'Sisa yang harus dibayar': ['Left to pay', '待支付', '残りの支払い', 'Por pagar'],
  'Sudah dibayar': ['Paid', '已支付', '支払済み', 'Pagado'],
  'Lunas': ['Paid', '已付清', '支払済み', 'Pagado'],
  'Tandai lunas': ['Mark as paid', '标记为已付', '支払済みにする', 'Marcar pagado'],
  'Batalkan lunas': ['Undo paid', '取消已付', '支払済みを取り消す', 'Deshacer pago'],
  'Catat sebagai pengeluaran': ['Log as expense', '记为支出', '支出として記録', 'Registrar como gasto'],
  'Nominal dibayar': ['Amount paid', '支付金额', '支払額', 'Importe pagado'],
  'Jatuh tempo': ['Due', '到期', '期日', 'Vence'],
  'Dibayar dari': ['Paid from', '付款账户', '支払元', 'Pagado desde'],
  'Tambah tagihan': ['Add bill', '添加账单', '請求を追加', 'Añadir factura'],
  'Tagihan baru': ['New bill', '新账单', '新しい請求', 'Nueva factura'],
  'Ubah tagihan': ['Edit bill', '编辑账单', '請求を編集', 'Editar factura'],
  'Langganan': ['Subscription', '订阅', 'サブスク', 'Suscripción'],
  'Cicilan': ['Instalment', '分期', '分割払い', 'Cuota'],
  'Frekuensi': ['Frequency', '频率', '頻度', 'Frecuencia'],
  'Bayar dari': ['Pay from', '付款账户', '支払元', 'Pagar desde'],
  'Tidak ada tagihan bulan ini': ['No bills this month', '本月无账单', '今月の請求はありません', 'Sin facturas este mes'],
  // worth & goals
  'Aset likuid': ['Liquid assets', '流动资产', '流動資産', 'Activos líquidos'],
  'Aset non-likuid': ['Non-liquid assets', '非流动资产', '固定資産', 'Activos no líquidos'],
  'Kas & bank': ['Cash & bank', '现金与银行', '現金・銀行', 'Efectivo y banco'],
  'Investasi': ['Investments', '投资', '投資', 'Inversiones'],
  'Emas': ['Gold', '黄金', '金', 'Oro'],
  'Kripto': ['Crypto', '加密货币', '暗号資産', 'Cripto'],
  'Properti': ['Property', '房产', '不動産', 'Inmuebles'],
  'Kendaraan': ['Vehicles', '车辆', '車両', 'Vehículos'],
  'Piutang': ['Receivables', '应收款', '貸付金', 'Por cobrar'],
  'Aset lain': ['Other assets', '其他资产', 'その他の資産', 'Otros activos'],
  'Pinjaman': ['Loans', '贷款', 'ローン', 'Préstamos'],
  'Likuid': ['Liquid', '流动', '流動', 'Líquido'],
  'Non-likuid': ['Non-liquid', '非流动', '非流動', 'No líquido'],
  'Tambah aset': ['Add asset', '添加资产', '資産を追加', 'Añadir activo'],
  'Terkumpul': ['Saved', '已存', '貯まった額', 'Ahorrado'],
  'Kurang': ['Remaining', '还差', '残り', 'Falta'],
  'Perlu disisihkan': ['Set aside', '需存入', '積立が必要', 'Apartar'],
  '+ Setor': ['+ Add money', '+ 存入', '+ 入金', '+ Aportar'],
  'Ambil': ['Withdraw', '取出', '引き出す', 'Retirar'],
  'Riwayat setoran': ['Top-up history', '存入记录', '入金履歴', 'Historial'],
  'Buat target': ['Create goal', '创建目标', '目標を作成', 'Crear meta'],
  'Belum ada target': ['No goals yet', '暂无目标', '目標はまだありません', 'Aún no hay metas'],
  'Nama target': ['Goal name', '目标名称', '目標名', 'Nombre de la meta'],
  'Jumlah target': ['Target amount', '目标金额', '目標額', 'Importe objetivo'],
  'Sudah terkumpul': ['Already saved', '已存金额', '既に貯めた額', 'Ya ahorrado'],
  'Tenggat (opsional)': ['Deadline (optional)', '截止日期（可选）', '期限（任意）', 'Fecha límite (opcional)'],
  'Grafik muncul setelah ada data 2 bulan': ['Chart appears after 2 months of data', '有2个月数据后显示图表', '2か月分のデータ後に表示', 'El gráfico aparece tras 2 meses'],
  // settings
  'Pelajari Celengan': ['Learn Celengan', '了解 Celengan', 'Celengan を知る', 'Aprende Celengan'],
  'Data contoh': ['Sample data', '示例数据', 'サンプルデータ', 'Datos de ejemplo'],
  'Putar ulang tur aplikasi': ['Replay the app tour', '重播应用导览', 'アプリツアーを再生', 'Repetir el recorrido'],
  'Akun & keamanan': ['Account & security', '账户与安全', 'アカウントとセキュリティ', 'Cuenta y seguridad'],
  'Profil': ['Profile', '个人资料', 'プロフィール', 'Perfil'],
  'Kunci aplikasi': ['App lock', '应用锁', 'アプリロック', 'Bloqueo'],
  'Detail kartu': ['Card details', '卡片详情', 'カード情報', 'Datos de tarjeta'],
  'Kelola data': ['Data management', '数据管理', 'データ管理', 'Gestión de datos'],
  'Kategori pemasukan': ['Income categories', '收入类别', '収入カテゴリ', 'Categorías de ingreso'],
  'Kategori pengeluaran': ['Expense categories', '支出类别', '支出カテゴリ', 'Categorías de gasto'],
  'Kategori aset': ['Asset categories', '资产类别', '資産カテゴリ', 'Categorías de activos'],
  'Daftar kartu': ['Card list', '卡片列表', 'カード一覧', 'Lista de tarjetas'],
  'Aturan kategori': ['Category rules', '分类规则', 'カテゴリルール', 'Reglas de categoría'],
  'Ekspor & impor': ['Export & import', '导出与导入', 'エクスポートとインポート', 'Exportar e importar'],
  'Backup & Cloud': ['Backup & cloud', '备份与云', 'バックアップとクラウド', 'Copia y nube'],
  'Kesehatan data': ['Data health', '数据健康', 'データの健康', 'Salud de datos'],
  'Otomasi': ['Automation', '自动化', '自動化', 'Automatización'],
  'Harga otomatis': ['Automatic prices', '自动价格', '自動価格', 'Precios automáticos'],
  'Preferensi': ['Preferences', '偏好', '設定', 'Preferencias'],
  'Tampilan': ['Appearance', '外观', '外観', 'Apariencia'],
  'Halaman awal': ['Start page', '起始页', '開始ページ', 'Página inicial'],
  'Notifikasi': ['Notifications', '通知', '通知', 'Notificaciones'],
  'Bahasa': ['Language', '语言', '言語', 'Idioma'],
  'Tentang': ['About', '关于', '情報', 'Acerca de'],
  'Tentang Celengan': ['About Celengan', '关于 Celengan', 'Celengan について', 'Acerca de Celengan'],
  'Apa yang baru': ["What's new", '新功能', '新機能', 'Novedades'],
  'Bagikan Celengan': ['Share Celengan', '分享 Celengan', 'Celengan を共有', 'Compartir Celengan'],
  'Hapus semua data': ['Erase all data', '清除所有数据', 'すべてのデータを消去', 'Borrar todos los datos'],
  'Aktif': ['On', '开', 'オン', 'Activado'],
  'Mati': ['Off', '关', 'オフ', 'Desactivado'],
  'Gelap': ['Dark', '深色', 'ダーク', 'Oscuro'],
  'Terang': ['Light', '浅色', 'ライト', 'Claro'],
  'Sistem': ['System', '系统', 'システム', 'Sistema'],
  'semua data tersimpan di perangkat ini saja.': ['all data stays on this device.', '所有数据仅保存在本设备。', 'すべてのデータはこの端末だけに保存。', 'todos los datos se quedan en este dispositivo.'],
  'Tema': ['Theme', '主题', 'テーマ', 'Tema'],
  'Warna aksen': ['Accent colour', '强调色', 'アクセントカラー', 'Color de acento'],
  'Dompet': ['Wallet', '钱包', '財布', 'Billetera'],
  'Gaya tumpukan kartu': ['Card stack style', '卡片堆叠样式', 'カードの重ね方', 'Estilo de pila'],
  'Ringkas': ['Compact', '紧凑', 'コンパクト', 'Compacto'],
  'Lega': ['Spacious', '宽松', 'ゆったり', 'Amplio'],
  'Tampilkan desimal': ['Show decimals', '显示小数', '小数を表示', 'Mostrar decimales'],
  'Tampilkan simbol mata uang': ['Show currency symbol', '显示货币符号', '通貨記号を表示', 'Mostrar símbolo'],
  'Warnai nominal': ['Colour-code amounts', '金额着色', '金額を色分け', 'Colorear importes'],
  'Keypad kalkulator': ['Calculator keypad', '计算器键盘', '電卓キーパッド', 'Teclado calculadora'],
  'Pengingat tagihan': ['Bill reminders', '账单提醒', '請求リマインダー', 'Recordatorios'],
  'Ingatkan sebelum jatuh tempo': ['Remind before due', '到期前提醒', '期日前に通知', 'Avisar antes'],
  'Mata uang utama': ['Main currency', '主要货币', 'メイン通貨', 'Moneda principal'],
  'Nama panggilan': ['Nickname', '昵称', 'ニックネーム', 'Apodo'],
  'Tanggal gajian': ['Payday', '发薪日', '給料日', 'Día de cobro'],
  'Gajian tiap tanggal': ['Payday each month', '每月发薪日', '毎月の給料日', 'Día de cobro'],
  'Sembunyikan nominal saat dibuka': ['Hide amounts on open', '打开时隐藏金额', '起動時に金額を隠す', 'Ocultar importes al abrir'],
  'Keamanan': ['Security', '安全', 'セキュリティ', 'Seguridad'],
  'Kunci saat aplikasi dibuka': ['Require unlock to open', '打开时需解锁', '起動時にロック解除', 'Desbloquear al abrir'],
  'Ganti PIN': ['Change PIN', '更改 PIN', 'PINを変更', 'Cambiar PIN'],
  'Hapus PIN': ['Remove PIN', '删除 PIN', 'PINを削除', 'Quitar PIN'],
  'Buat PIN 6 digit': ['Create a 6-digit PIN', '创建 6 位 PIN', '6桁のPINを作成', 'Crear PIN de 6 dígitos'],
  'Celengan terkunci': ['Celengan is locked', 'Celengan 已锁定', 'Celengan はロック中', 'Celengan bloqueado'],
  'Masukkan PIN untuk membuka': ['Enter your PIN to open', '输入 PIN 解锁', 'PINを入力して開く', 'Introduce tu PIN'],
  'Masukkan PIN': ['Enter PIN', '输入 PIN', 'PINを入力', 'Introduce el PIN'],
  'Profil baru': ['New profile', '新资料', '新しいプロフィール', 'Nuevo perfil'],
  'Nama profil': ['Profile name', '资料名称', 'プロフィール名', 'Nombre del perfil'],
  'Ubah profil': ['Edit profile', '编辑资料', 'プロフィールを編集', 'Editar perfil'],
  'Hapus profil': ['Delete profile', '删除资料', 'プロフィールを削除', 'Eliminar perfil'],
  'Simpan ke mana saja': ['Save anywhere', '保存到任意位置', 'どこにでも保存', 'Guardar en cualquier sitio'],
  'Bagikan backup': ['Share backup', '分享备份', 'バックアップを共有', 'Compartir copia'],
  'Pulihkan dari file': ['Restore from file', '从文件恢复', 'ファイルから復元', 'Restaurar de archivo'],
  'Google Drive otomatis': ['Automatic Google Drive', 'Google Drive 自动备份', 'Google Drive 自動', 'Google Drive automático'],
  'Backup terenkripsi': ['Encrypted backup', '加密备份', '暗号化バックアップ', 'Copia cifrada'],
  'Pulihkan dari Drive': ['Restore from Drive', '从 Drive 恢复', 'Drive から復元', 'Restaurar desde Drive'],
  'Putuskan Google Drive': ['Disconnect Google Drive', '断开 Google Drive', 'Google Drive を切断', 'Desconectar Google Drive'],
  'Hubungkan Google Drive': ['Connect Google Drive', '连接 Google Drive', 'Google Drive に接続', 'Conectar Google Drive'],
  'Terhubung': ['Connected', '已连接', '接続済み', 'Conectado'],
  'Impor CSV': ['Import CSV', '导入 CSV', 'CSV をインポート', 'Importar CSV'],
  'Impor backup': ['Import backup', '导入备份', 'バックアップをインポート', 'Importar copia'],
  'Impor riwayat CSV': ['Import CSV history', '导入 CSV 记录', 'CSV履歴をインポート', 'Importar historial CSV'],
  'Ekspor transaksi (CSV)': ['Export transactions (CSV)', '导出交易 (CSV)', '取引をエクスポート (CSV)', 'Exportar movimientos (CSV)'],
  'Ekspor backup terenkripsi': ['Export encrypted backup', '导出加密备份', '暗号化バックアップを書き出す', 'Exportar copia cifrada'],
  'Isi backup': ['In this backup', '备份内容', 'バックアップの内容', 'En esta copia'],
  'Data tersimpan': ['Stored data', '已存数据', '保存データ', 'Datos guardados'],
  'Yang memakan tempat': ['What takes room', '占用空间', '容量の内訳', 'Qué ocupa espacio'],
  'Sehat': ['Healthy', '健康', '良好', 'Saludable'],
  'Harga emas otomatis': ['Automatic gold price', '自动金价', '金価格を自動更新', 'Precio del oro automático'],
  'Harga yang dipakai': ['Prices in use', '使用中的价格', '使用中の価格', 'Precios en uso'],
  'Perbarui sekarang': ['Refresh now', '立即刷新', '今すぐ更新', 'Actualizar ahora'],
  'Harga bisa tertunda. Bukan saran investasi.': ['Prices may be delayed. Not investment advice.', '价格可能有延迟。非投资建议。', '価格は遅れる場合があります。投資助言ではありません。', 'Los precios pueden tener retraso. No es asesoramiento.'],
  'Urutkan': ['Reorder', '排序', '並べ替え', 'Ordenar'],
  'Pencapaian': ['Milestones', '里程碑', 'マイルストーン', 'Hitos'],
  'Minggu ini': ['This week', '本周', '今週', 'Esta semana'],
  'hari berturut-turut': ['days in a row', '连续天数', '日連続', 'días seguidos'],
  'Streak': ['Streak', '连续记录', '連続記録', 'Racha'],
  'Diarsipkan': ['Archived', '已归档', 'アーカイブ済み', 'Archivadas'],
  'Belum ada aturan': ['No rules yet', '暂无规则', 'ルールはまだありません', 'Aún no hay reglas'],
  'Buat aturan': ['Create rule', '创建规则', 'ルールを作成', 'Crear regla'],
  'Pengingat aktif 🔔': ['Reminders on 🔔', '提醒已开启 🔔', 'リマインダー オン 🔔', 'Recordatorios activados 🔔'],
  'Aman': ['Safe', '可用', '安全', 'Seguro'],
  '/ hari': ['/ day', '/ 天', '/ 日', '/ día'],
  '/ bulan': ['/ month', '/ 月', '/ 月', '/ mes'],
  'hari lagi': ['days left', '天后到期', '日後', 'días restantes'],
  'Tagihan kartu': ['Card bill', '信用卡账单', 'カード請求', 'Factura de tarjeta'],
  'transaksi': ['transactions', '笔交易', '件の取引', 'movimientos'],
  'per hari': ['per day', '每天', '1日あたり', 'por día'],
  'hari': ['days', '天', '日', 'días'],
  'hari yang sama': ['same days', '相同天数', '同じ日数', 'mismos días'],
  'Masuk Desember': ['In December', '十二月收入', '12月の入金', 'Entradas diciembre'],
  'tersisa': ['left', '剩余', '残り', 'restante'],
  'terlalu cepat': ['too fast', '太快', '早すぎ', 'demasiado rápido'],
  'agak cepat': ['a bit fast', '稍快', 'やや早い', 'algo rápido'],
  'lewat batas': ['over budget', '超预算', '予算超過', 'excedido'],
  'Terlambat': ['Late', '逾期', '遅延', 'Atrasado'],
  'tahunan': ['yearly', '每年', '毎年', 'anual'],
  'Selesai': ['Done', '已结束', '完了', 'Terminado'],
  'Belum pernah': ['Never', '从未', '未実施', 'Nunca'],
  'belum pernah': ['never', '从未', '未実施', 'nunca'],
  'baru saja': ['just now', '刚刚', 'たった今', 'ahora mismo'],
  'Backup terakhir:': ['Last backup:', '上次备份：', '前回のバックアップ：', 'Última copia:'],
  'Backup Drive terakhir': ['Last Drive backup', '上次 Drive 备份', '前回の Drive バックアップ', 'Última copia en Drive'],
  'Jadwal': ['Schedule', '计划', 'スケジュール', 'Horario'],
  'Harian, saat dibuka': ['Daily, when opened', '每天打开时', '毎日・起動時', 'Diario, al abrir'],
  'Menyimpan 5 backup terakhir': ['Keeps the last 5 backups', '保留最近 5 个备份', '最新5件を保存', 'Guarda las 5 últimas'],
  'Untuk HP baru atau setelah reset': ['For a new phone or after a reset', '用于新手机或重置后', '新しい端末やリセット後に', 'Para un móvil nuevo o tras reiniciar'],
  'Pilih Drive, OneDrive, Dropbox, WhatsApp…': ['Pick Drive, OneDrive, Dropbox, WhatsApp…', '选择 Drive、OneDrive、Dropbox、WhatsApp…', 'Drive、OneDrive、Dropbox、WhatsApp…を選択', 'Elige Drive, OneDrive, Dropbox, WhatsApp…'],
  'Pilih file backup .json': ['Pick a .json backup file', '选择 .json 备份文件', '.json バックアップを選択', 'Elige un archivo .json'],
  'Satu file berisi semua di bawah, dikunci PIN': ['One file with everything below, locked with your PIN', '一个包含以下全部内容的文件，用 PIN 锁定', '以下すべてを含む1ファイル（PINで保護）', 'Un archivo con todo, protegido con PIN'],
  'Dari file atau Google Drive': ['From a file or Google Drive', '来自文件或 Google Drive', 'ファイルまたは Google Drive から', 'Desde archivo o Google Drive'],
  'Dari bank, Excel, atau aplikasi lain': ['From your bank, Excel or another app', '来自银行、Excel 或其他应用', '銀行・Excel・他アプリから', 'Desde tu banco, Excel u otra app'],
  'Buka di Excel / Google Sheets': ['Open in Excel / Google Sheets', '在 Excel / Google 表格中打开', 'Excel / Google スプレッドシートで開く', 'Abrir en Excel / Google Sheets'],
  'Ganti / tambah profil': ['Switch / add profile', '切换 / 添加资料', 'プロフィールを切替 / 追加', 'Cambiar / añadir perfil'],
  'Celengan tidak punya akun online. Semua profil hanya ada di HP ini.': ['Celengan has no online account. All profiles live only on this phone.', 'Celengan 没有在线账户。所有资料仅保存在本手机。', 'Celengan にオンラインアカウントはありません。プロフィールはこの端末のみ。', 'Celengan no tiene cuenta en línea. Los perfiles viven solo en este móvil.'],
  'Siklus anggaran mulai tanggal ini': ['Budget cycle starts on this day', '预算周期从这天开始', '予算サイクルの開始日', 'El ciclo empieza este día'],
  'Kunci lagi setelah di latar belakang': ['Lock again after being in the background', '后台后再次锁定', 'バックグラウンド後に再ロック', 'Bloquear tras estar en segundo plano'],
  'Langsung': ['Immediately', '立即', 'すぐに', 'Inmediatamente'],
  '30 detik': ['30 seconds', '30 秒', '30秒', '30 segundos'],
  '1 menit': ['1 minute', '1 分钟', '1分', '1 minuto'],
  '5 menit': ['5 minutes', '5 分钟', '5分', '5 minutos'],
  'PIN aktif': ['PIN on', 'PIN 已启用', 'PIN オン', 'PIN activado'],
  'Belum ada PIN': ['No PIN yet', '尚未设置 PIN', 'PIN 未設定', 'Sin PIN aún'],
  'Lupa PIN tidak bisa dipulihkan. Simpan cadangan data secara berkala.': ['A forgotten PIN cannot be recovered. Back up regularly.', '忘记的 PIN 无法找回。请定期备份。', 'PIN を忘れると復元できません。定期的にバックアップを。', 'Un PIN olvidado no se recupera. Haz copias a menudo.'],
  'Semua data hanya ada di HP ini. Nomor kartu dienkripsi dengan PIN, jadi tidak bisa dibaca tanpa PIN, bahkan dari file cadangan.': ['All data stays on this phone. Card numbers are encrypted with your PIN and unreadable without it, even from a backup file.', '所有数据仅在本手机。卡号用 PIN 加密，没有 PIN 无法读取，即使是备份文件。', 'データはこの端末だけ。カード番号は PIN で暗号化され、バックアップからも読めません。', 'Todo queda en este móvil. Los números de tarjeta se cifran con tu PIN, ilegibles sin él, incluso en copias.'],
  'Simpan sekali': ['Save once', '保存一次', '一度保存', 'Guarda una vez'],
  'Buka untuk melihat': ['Unlock to see it', '解锁查看', 'ロック解除して表示', 'Desbloquea para verlo'],
  'Salin lalu tempel': ['Copy, then paste', '复制后粘贴', 'コピーして貼り付け', 'Copia y pega'],
  'Detailmu tetap privat': ['Your details stay private', '你的信息保持私密', '情報は非公開のまま', 'Tus datos son privados'],
  'Hanya di HP ini': ['Only on this phone', '仅在本手机', 'この端末のみ', 'Solo en este móvil'],
  'Ikut backup, tetap terkunci': ['In backups, still locked', '包含在备份中，仍加密', 'バックアップ内でも暗号化', 'En copias, sigue cifrado'],
  'Buka setiap kali': ['Unlock every time', '每次都需解锁', '毎回ロック解除', 'Desbloquea cada vez'],
  'Tanpa CVV': ['No CVV', '不保存 CVV', 'CVV なし', 'Sin CVV'],
  'Bagikan ke Celengan': ['Share to Celengan', '分享到 Celengan', 'Celengan に共有', 'Compartir con Celengan'],
  'Tempel pesan': ['Paste a message', '粘贴消息', 'メッセージを貼り付け', 'Pegar un mensaje'],
  'Pintasan layar utama': ['Home screen shortcut', '主屏幕快捷方式', 'ホーム画面ショートカット', 'Acceso directo'],
  'Atur aturan kategori': ['Manage category rules', '管理分类规则', 'カテゴリルールを管理', 'Gestionar reglas'],
  'Emas / gram': ['Gold / gram', '黄金 / 克', '金 / グラム', 'Oro / gramo'],
  'Harga dipakai / gram': ['Price in use / gram', '使用价格 / 克', '使用価格 / g', 'Precio usado / g'],
  'Selisih harga toko (%)': ['Shop markup (%)', '店铺溢价 (%)', '店頭価格差 (%)', 'Margen de tienda (%)'],
  'mis. 8 untuk mendekati Antam': ['e.g. 8 to match retail', '例如 8 接近零售价', '例：8で店頭価格に近づける', 'p. ej. 8 para precio minorista'],
  'Kirim notifikasi uji': ['Send a test notification', '发送测试通知', 'テスト通知を送信', 'Enviar notificación de prueba'],
  'Tab yang terbuka saat aplikasi dibuka': ['The tab that opens when you start the app', '启动应用时打开的标签', '起動時に開くタブ', 'La pestaña al abrir la app'],
  'Semua total dihitung dalam mata uang ini': ['All totals use this currency', '所有总计使用此货币', 'すべての合計をこの通貨で計算', 'Todos los totales usan esta moneda'],
  'Nama kategori dan catatan yang kamu tulis sendiri tidak diterjemahkan.': ['Category names and notes you write yourself are not translated.', '你自己写的类别名和备注不会被翻译。', '自分で書いたカテゴリ名やメモは翻訳されません。', 'Los nombres y notas que escribes no se traducen.'],
  'Data': ['Data', '数据', 'データ', 'Datos'],
  'Enkripsi': ['Encryption', '加密', '暗号化', 'Cifrado'],
  'Backup': ['Backup', '备份', 'バックアップ', 'Copia'],
  'Versi': ['Version', '版本', 'バージョン', 'Versión'],
  'Penyimpanan permanen': ['Persistent storage', '持久存储', '永続ストレージ', 'Almacenamiento persistente'],
  'Kuota browser': ['Browser quota', '浏览器配额', 'ブラウザ容量', 'Cuota del navegador'],
  'Backup terakhir': ['Last backup', '上次备份', '前回のバックアップ', 'Última copia'],
  'Kartu, tagihan, dan lainnya': ['Cards, bills and the rest', '卡片、账单等', 'カード・請求など', 'Tarjetas, facturas y más'],
  'Aset & target': ['Assets & goals', '资产与目标', '資産と目標', 'Activos y metas'],
  'Riwayat kekayaan': ['Net worth history', '净资产历史', '純資産の履歴', 'Historial de patrimonio'],
  'Matikan untuk kembali ke datamu': ['Turn off to return to your data', '关闭以返回你的数据', 'オフにすると自分のデータに戻ります', 'Desactiva para volver a tus datos'],
  'Lihat aplikasi dengan data contoh, datamu tetap aman': ['Try the app with sample data, your data stays safe', '用示例数据体验，你的数据保持不变', 'サンプルで試せます。データはそのまま', 'Prueba con datos de ejemplo, los tuyos quedan a salvo'],
  'Coba demo': ['Try the demo', '试用演示', 'デモを試す', 'Probar la demo'],
  'Mode demo': ['Demo mode', '演示模式', 'デモモード', 'Modo demo'],
  'Lihat semua fitur dengan isi contoh, datamu tetap aman': ['See every feature with sample content, your data stays safe', '用示例内容查看所有功能，数据保持安全', 'サンプルで全機能を確認。データはそのまま', 'Mira todas las funciones con ejemplos, tus datos a salvo'],
  'Coba demo dulu': ['Try the demo first', '先试用演示', 'まずデモを試す', 'Prueba la demo primero'],
  'Data sebelumnya ditemukan': ['Earlier data found', '发现之前的数据', '以前のデータが見つかりました', 'Datos anteriores encontrados'],
  'Keluar demo, kembali ke datamu': ['Exit demo, back to your data', '退出演示，返回你的数据', 'デモを終了して戻る', 'Salir de la demo'],
  'Ringkasan': ['Overview', '概览', '概要', 'Resumen'],
  'Tren pengeluaran': ['Spending trend', '支出趋势', '支出の推移', 'Tendencia de gasto'],
  'Kategori teratas': ['Top category', '最高类别', 'トップカテゴリ', 'Categoría principal'],
  'Anggaran / hari': ['Budget / day', '每日预算', '1日の予算', 'Presupuesto / día'],
  'Arus uang': ['Money flow', '资金流', 'お金の流れ', 'Flujo de dinero'],
  'Rasio tabungan': ['Savings rate', '储蓄率', '貯蓄率', 'Tasa de ahorro'],
  'Sisa pemasukan': ['Income left', '剩余收入', '残りの収入', 'Ingreso restante'],
  'Tambah sebagai tagihan': ['Add as bill', '添加为账单', '請求として追加', 'Añadir como factura'],
  'Bukan tagihan': ['Not a bill', '不是账单', '請求ではない', 'No es factura'],
  'Abaikan': ['Ignore', '忽略', '無視', 'Ignorar'],
  'Akan diterima': ['To receive', '待收', '受取予定', 'Por cobrar'],
  'Impor dari Excel / CSV': ['Import from Excel / CSV', '从 Excel / CSV 导入', 'Excel / CSV からインポート', 'Importar de Excel / CSV'],
  'Ekspor semua ke Excel': ['Export everything to Excel', '全部导出到 Excel', 'すべて Excel に書き出す', 'Exportar todo a Excel'],
  'Kirim / bagikan backup': ['Send / share backup', '发送 / 分享备份', 'バックアップを送信 / 共有', 'Enviar / compartir copia'],
  'Unduh backup ke HP': ['Download backup to phone', '下载备份到手机', 'バックアップを端末に保存', 'Descargar copia al móvil'],
  'Buka backup dari HP lain': ['Open a backup from another phone', '打开另一部手机的备份', '別の端末のバックアップを開く', 'Abrir copia de otro móvil'],
  'Gabungkan': ['Merge', '合并', '統合', 'Combinar'],
  'Ganti semua': ['Replace all', '全部替换', 'すべて置き換え', 'Reemplazar todo'],
  'Template Excel': ['Excel template', 'Excel 模板', 'Excel テンプレート', 'Plantilla Excel'],
  'Template CSV': ['CSV template', 'CSV 模板', 'CSV テンプレート', 'Plantilla CSV'],
  'AI · Scan struk': ['AI · Receipt scan', 'AI · 扫描收据', 'AI · レシート読取', 'IA · Escanear recibo'],
  'Scan struk': ['Scan receipt', '扫描收据', 'レシート読取', 'Escanear recibo'],
  'Claude sedang membaca struk…': ['Claude is reading the receipt…', 'Claude 正在读取收据…', 'Claude がレシートを読み取り中…', 'Claude está leyendo el recibo…'],
  'Foto ulang': ['Retake', '重拍', '撮り直す', 'Repetir foto'],
  'Coba lagi': ['Try again', '重试', '再試行', 'Reintentar'],
  'Google Sheets': ['Google Sheets', 'Google 表格', 'Google スプレッドシート', 'Google Sheets'],
  'Ada data lebih baru dari HP lain': ['Newer data from another phone', '另一部手机有更新的数据', '別の端末に新しいデータがあります', 'Hay datos más nuevos de otro móvil'],
  'Lihat & gabungkan': ['Review & merge', '查看并合并', '確認して統合', 'Revisar y combinar'],
  // default categories
  'Makan & Minum': ['Food & drink', '餐饮', '飲食', 'Comida y bebida'],
  'Belanja': ['Shopping', '购物', '買い物', 'Compras'],
  'Transportasi': ['Transport', '交通', '交通', 'Transporte'],
  'Tagihan & Utilitas': ['Bills & utilities', '账单与水电', '公共料金', 'Facturas y servicios'],
  'Hiburan & Langganan': ['Fun & subscriptions', '娱乐与订阅', '娯楽・サブスク', 'Ocio y suscripciones'],
  'Kesehatan': ['Health', '健康', '健康', 'Salud'],
  'Rumah Tangga': ['Household', '家居', '日用品', 'Hogar'],
  'Pendidikan': ['Education', '教育', '教育', 'Educación'],
  'Fashion': ['Fashion', '服饰', 'ファッション', 'Moda'],
  'Sosial & Hadiah': ['Social & gifts', '社交与礼物', '交際・ギフト', 'Social y regalos'],
  'Gaji': ['Salary', '工资', '給料', 'Salario'],
  'Bonus & THR': ['Bonus', '奖金', 'ボーナス', 'Bonificación'],
  'Usaha / Freelance': ['Business / freelance', '生意 / 自由职业', '事業・フリーランス', 'Negocio / freelance'],
  'Hasil Investasi': ['Investment income', '投资收益', '投資収益', 'Rendimientos'],
  'Pemasukan Lain': ['Other income', '其他收入', 'その他の収入', 'Otros ingresos'],
  'Tanpa kategori': ['Uncategorised', '未分类', '未分類', 'Sin categoría'],
};

// whole-string patterns with numbers
const P = [
  [/^(\d+) hari lagi$/, ['$1 days left', '还剩 $1 天', 'あと$1日', 'Faltan $1 días']],
  [/^Telat (\d+) hari$/, ['$1 days late', '逾期 $1 天', '$1日遅れ', '$1 días de retraso']],
  [/^(\d+) transaksi$/, ['$1 transactions', '$1 笔交易', '$1件の取引', '$1 movimientos']],
  [/^(\d+) hari$/, ['$1 days', '$1 天', '$1日', '$1 días']],
  [/^(.+) terpakai$/, ['$1 used', '已用 $1', '$1 使用', '$1 usado']],
  [/^(.+) lunas$/, ['$1 paid', '已付 $1', '$1 支払済み', '$1 pagado']],
  [/^dari (.+)$/, ['of $1', '共 $1', '/ $1', 'de $1']],
  [/^Aman (.+) \/ hari$/, ['Safe $1 / day', '每天可用 $1', '1日 $1 まで', 'Seguro $1 / día']],
  [/^Terbaik: (\d+) hari$/, ['Best: $1 days', '最佳：$1 天', '最高：$1日', 'Mejor: $1 días']],
  [/^(\d+) minggu terakhir$/, ['Last $1 weeks', '近 $1 周', '過去$1週間', 'Últimas $1 semanas']],
  [/^Tercatat (.+)$/, ['Logged $1', '已记录 $1', '$1 を記録', 'Registrado $1']],
];
// single words inside longer strings (months, days)
const W = {
  Januari: ['January', '一月', '1月', 'enero'], Februari: ['February', '二月', '2月', 'febrero'], Maret: ['March', '三月', '3月', 'marzo'],
  April: ['April', '四月', '4月', 'abril'], Mei: ['May', '五月', '5月', 'mayo'], Juni: ['June', '六月', '6月', 'junio'],
  Juli: ['July', '七月', '7月', 'julio'], Agustus: ['August', '八月', '8月', 'agosto'], September: ['September', '九月', '9月', 'septiembre'],
  Oktober: ['October', '十月', '10月', 'octubre'], November: ['November', '十一月', '11月', 'noviembre'], Desember: ['December', '十二月', '12月', 'diciembre'],
  Agu: ['Aug', '8月', '8月', 'ago'], Okt: ['Oct', '10月', '10月', 'oct'], Des: ['Dec', '12月', '12月', 'dic'],
  Senin: ['Monday', '星期一', '月曜日', 'lunes'], Selasa: ['Tuesday', '星期二', '火曜日', 'martes'], Rabu: ['Wednesday', '星期三', '水曜日', 'miércoles'],
  Kamis: ['Thursday', '星期四', '木曜日', 'jueves'], Jumat: ['Friday', '星期五', '金曜日', 'viernes'], Sabtu: ['Saturday', '星期六', '土曜日', 'sábado'],
  Sen: ['Mon', '一', '月', 'lun'], Rab: ['Wed', '三', '水', 'mié'], Jum: ['Fri', '五', '金', 'vie'],
};

let current = -1;
export function translate(str) {
  if (current < 0 || !str) return str;
  const key = str.trim();
  if (!key) return str;
  const hit = D[key];
  if (hit) return str.replace(key, hit[current]);
  for (const [re, out] of P) {
    const m = key.match(re);
    if (m) return str.replace(key, out[current].replace(/\$(\d)/g, (_, n) => translate(m[n]) || m[n]));
  }
  if (key.includes(' · ')) {
    const parts = key.split(' · ').map((p) => translate(p));
    const r = parts.join(' · ');
    if (r !== key) return str.replace(key, r);
  }
  if (/·$/.test(key)) {
    const r = translate(key.replace(/\s*·$/, ''));
    if (r !== key.replace(/\s*·$/, '')) return str.replace(key, r + ' ·');
  }
  if (/[A-Z][a-z]+/.test(key)) {
    const r = key.replace(/\b(Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember|Agu|Okt|Des|Senin|Selasa|Rabu|Kamis|Jumat|Sabtu|Sen|Rab|Jum)\b/g, (w) => W[w]?.[current] || w);
    if (r !== key) return str.replace(key, r);
  }
  return str;
}
export const useT = () => {
  const { s } = useStore();
  current = (LANGS[s.lang] || LANGS.id).i;
  return translate;
};

// ---------- DOM translator ----------
let observer = null;
const ATTRS = ['placeholder', 'aria-label', 'title'];
function walk(node) {
  if (node.nodeType === 3) {
    const v = node.nodeValue;
    const t = translate(v);
    if (t !== v) node.nodeValue = t;
    return;
  }
  if (node.nodeType !== 1 || node.tagName === 'SCRIPT' || node.tagName === 'STYLE' || node.isContentEditable) return;
  if (node.tagName === 'INPUT' || node.tagName === 'TEXTAREA') {
    for (const a of ATTRS) if (node.hasAttribute(a)) { const v = node.getAttribute(a), t = translate(v); if (t !== v) node.setAttribute(a, t); }
    return;
  }
  for (const a of ATTRS) if (node.hasAttribute?.(a)) { const v = node.getAttribute(a), t = translate(v); if (t !== v) node.setAttribute(a, t); }
  for (const c of node.childNodes) walk(c);
}

export function installTranslator(lang) {
  current = (LANGS[lang] || LANGS.id).i;
  document.documentElement.lang = lang || 'id';
  if (observer) { observer.disconnect(); observer = null; }
  if (current < 0) return;
  walk(document.body);
  observer = new MutationObserver((muts) => {
    observer.disconnect();
    for (const m of muts) {
      if (m.type === 'characterData') walk(m.target);
      else if (m.type === 'attributes') walk(m.target);
      else m.addedNodes.forEach(walk);
    }
    observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  });
  observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}

export function LanguagePage() {
  const { s, setSettings } = useStore();
  const cur = s.lang || 'id';
  return (
    <div className="screen">
      <PageHeader title="Bahasa" />
      <div className="card list">
        {Object.entries(LANGS).map(([k, l]) => (
          <button key={k} className="cat-row" onClick={() => {
            if (k === cur) return;
            setSettings({ lang: k });
            setTimeout(() => location.reload(), 250);
          }}>
            <span style={{ fontSize: 22 }}>{l.flag}</span>
            <div className="grow strong">{l.name}</div>
            {k === cur && <Check size={19} className="accent-text" />}
          </button>
        ))}
      </div>
      <p className="muted small center">Nama kategori dan catatan yang kamu tulis sendiri tidak diterjemahkan.</p>
    </div>
  );
}
