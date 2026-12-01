import { html } from './vendor/preact-htm.js';

// Hizmeti sunanın bilgileri: köşeli parantezleri kendi bilgilerinizle değiştirin.
export const OPERATOR = { name: '[Ad Soyad / Şirket unvanı]', email: '[iletişim e-postası]', address: '[açık adres: giriş yaptıktan sonra görünür]' };
export const UPDATED = '30.11.2026';

const Data = () => html`<table class="kv"><thead><tr><th>Kişi grubu</th><th>Veri</th><th>Amaç</th></tr></thead><tbody>
  <tr><td>Öğrenci</td><td>Ad soyad, okul numarası, sınıf/şube, sınav cevapları, net/puan/sıralama, (online sınavda) sekmeden çıkma sayısı</td><td>Deneme sınavlarının değerlendirilmesi, karne ve analiz üretimi</td></tr>
  <tr><td>Veli</td><td>Telefon numarası (okul eklerse)</td><td>Sonucun veliye iletilmesi</td></tr>
  <tr><td>Öğretmen / yönetici</td><td>Ad soyad, e-posta, şifre (geri döndürülemez özet olarak), işlem kayıtları ve IP adresi</td><td>Hesap yönetimi, güvenlik, erişim denetimi</td></tr>
</tbody></table>`;

const Rights = () => html`<ul>
  <li>Kişisel verinizin işlenip işlenmediğini öğrenme, işlenmişse bilgi talep etme,</li>
  <li>İşlenme amacını ve amaca uygun kullanılıp kullanılmadığını öğrenme,</li>
  <li>Yurt içinde veya yurt dışında aktarıldığı üçüncü kişileri bilme,</li>
  <li>Eksik veya yanlış işlenmişse düzeltilmesini, KVKK m.7 şartlarıyla silinmesini veya yok edilmesini isteme ve bunların aktarılan kişilere bildirilmesini isteme,</li>
  <li>Münhasıran otomatik sistemlerle analiz edilmesi sonucu aleyhinize bir sonuç çıkmasına itiraz etme,</li>
  <li>Kanuna aykırı işleme nedeniyle zarara uğramanız hâlinde zararın giderilmesini talep etme.</li></ul>`;

export function Aydinlatma() {
  return html`<div class="doc">
    <h1>Kişisel Verilerin Korunması Hakkında Aydınlatma Metni</h1>
    <p class="mute small">Son güncelleme: ${UPDATED}</p>
    <p>Bu metin, 6698 sayılı Kişisel Verilerin Korunması Kanunu (“KVKK”) m.10 ve Aydınlatma Yükümlülüğünün Yerine Getirilmesinde Uyulacak Usul ve Esaslar Hakkında Tebliğ uyarınca, NetSınav deneme sınavı ve optik okuma hizmeti kapsamında işlenen kişisel veriler hakkında bilgi vermek amacıyla hazırlanmıştır.</p>
    <h2>1. Veri sorumlusu ve veri işleyen</h2>
    <p>Öğrenci ve veli verileri bakımından <b>veri sorumlusu</b>, NetSınav'ı kullanan <b>okul / dershane / kurumdur</b>. NetSınav hizmetini sunan <b>${OPERATOR.name}</b> (“NetSınav”), bu verileri yalnızca kurumun talimatıyla ve kurum adına işleyen <b>veri işleyendir</b>. Öğretmen ve yönetici hesap verileri bakımından NetSınav veri sorumlusudur.</p>
    <h2>2. İşlenen kişisel veriler ve amaçları</h2><${Data}/>
    <h2>3. Hukuki sebepler (KVKK m.5/2)</h2>
    <p>Veriler; eğitim hizmetinin ve kurumla yapılan sözleşmenin ifası için gerekli olması (c), kurumun hukuki yükümlülüklerini yerine getirmesi (ç) ve ilgili kişinin temel hak ve özgürlüklerine zarar vermemek kaydıyla kurumun meşru menfaati (f) hukuki sebeplerine dayanılarak işlenir. Özel nitelikli kişisel veri (sağlık, din, biyometrik vb.) <b>işlenmez</b>; kurumların sisteme bu tür veri girmemesi gerekir.</p>
    <h2>4. Toplama yöntemi</h2>
    <p>Veriler; kurumun öğrenci listesini sisteme girmesi veya Excel ile aktarması, optik formların telefon kamerası/fotoğrafla okutulması, öğrencinin online sınavda cevap vermesi ve öğretmenlerin hesap oluşturması yoluyla, elektronik ortamda otomatik ve kısmen otomatik yöntemlerle toplanır.</p>
    <h2>5. Aktarım</h2>
    <p>Kişisel veriler satılmaz, reklam veya profil çıkarma amacıyla kullanılmaz ve kurum dışındaki üçüncü kişilerle paylaşılmaz. Veriler Türkiye'deki sunucuda saklanır. Sunucuya erişim, uçtan uca şifreli bağlantı sağlayan bir ağ hizmeti (Tailscale) üzerinden yapılır; bu hizmet şifreli trafiği yalnızca iletir, içeriğe erişemez. Sitenin arayüz dosyaları GitHub Pages'te barındırılır ve buraya kişisel veri gönderilmez. Kurumun öğretmenleri sonuçları kendi WhatsApp hesaplarından velilere iletmeyi seçerse bu aktarım kurumun kendi işlemidir. Aynı paylaşılan denemeyi uygulayan kurumlar arasında yalnızca <b>kimliksiz ortalamalar</b> gösterilir.</p>
    <h2>6. Saklama süresi</h2>
    <p>Veriler, kurumun hesabı açık olduğu sürece saklanır. Kurum yöneticisi Ayarlar sayfasından tüm verileri indirebilir ve hesabı kalıcı olarak silebilir; silinen veriler en geç 14 gün içinde yedeklerden de kalkar. Erişim kayıtları güvenlik amacıyla 1 yıl tutulur. Öğrenci karne bağlantıları 1 yıl geçerlidir ve öğretmen tarafından her an yenilenerek iptal edilebilir.</p>
    <h2>7. Haklarınız (KVKK m.11)</h2><${Rights}/>
    <p>Öğrenci ve veli olarak taleplerinizi öncelikle veri sorumlusu olan <b>okulunuza / kurumunuza</b> iletmeniz gerekir. Öğretmen hesabınızla ilgili talepleri <b>${OPERATOR.email}</b> adresine iletebilirsiniz. Talepler en geç 30 gün içinde ücretsiz olarak sonuçlandırılır.</p>
    <p class="mute small">${OPERATOR.name} · ${OPERATOR.address} · ${OPERATOR.email}</p>
  </div>`;
}

export function Sozlesme() {
  return html`<div class="doc">
    <h1>Veri İşleme Sözleşmesi</h1>
    <p class="mute small">Son güncelleme: ${UPDATED}</p>
    <p>Bu sözleşme, NetSınav'da kurum hesabı açan okul / dershane / kurum (“Veri Sorumlusu”) ile hizmeti sunan <b>${OPERATOR.name}</b> (“Veri İşleyen”) arasında, 6698 sayılı KVKK m.12/2 uyarınca kurulur. Kurum hesabı açılırken bu metnin onaylanmasıyla yürürlüğe girer.</p>
    <h2>1. Konu ve kapsam</h2>
    <p>Veri İşleyen; Veri Sorumlusunun öğrenci, veli ve personel verilerini yalnızca deneme sınavlarının hazırlanması, optik okunması, değerlendirilmesi, raporlanması ve online sınav hizmeti amacıyla işler. İşlenen veri kategorileri:</p><${Data}/>
    <h2>2. Veri İşleyenin yükümlülükleri</h2>
    <ol>
      <li>Verileri yalnızca Veri Sorumlusunun talimatıyla ve bu sözleşmedeki amaçlarla işler; kendi amaçları için kullanmaz, satmaz, reklam için kullanmaz.</li>
      <li>KVKK m.12 kapsamında aşağıdaki teknik ve idari tedbirleri alır (Ek-1).</li>
      <li>Verilere yalnızca hizmetin yürütülmesi için zorunlu olan yetkili kişilerin erişmesini sağlar ve bu kişileri gizlilikle yükümlü kılar.</li>
      <li>Bir veri ihlalini öğrendiğinde, gecikmeksizin ve en geç 24 saat içinde Veri Sorumlusunu bilgilendirir, etkisini azaltmak için gerekli önlemleri alır ve Veri Sorumlusunun Kişisel Verileri Koruma Kurulu'na 72 saat içinde yapacağı bildirim için gereken bilgileri sağlar.</li>
      <li>İlgili kişi başvurularına cevap verilebilmesi için Veri Sorumlusuna makul destek sağlar.</li>
      <li>Alt veri işleyen kullanmaz; kullanması gerekirse Veri Sorumlusunu önceden bilgilendirir. Halihazırda kullanılan altyapı hizmetleri: şifreli ağ bağlantısı (Tailscale, içeriğe erişimi yoktur) ve kişisel veri içermeyen arayüz barındırma (GitHub Pages).</li>
      <li>Sözleşme sona erdiğinde veya Veri Sorumlusu hesabı sildiğinde verileri siler; yedeklerdeki kopyalar en geç 14 gün içinde kendiliğinden silinir. Veri Sorumlusu, silmeden önce tüm verilerini Ayarlar sayfasından indirebilir.</li>
    </ol>
    <h2>3. Veri Sorumlusunun yükümlülükleri</h2>
    <ol>
      <li>İlgili kişileri (öğrenci, veli, personel) KVKK m.10 uyarınca aydınlatır ve gerekiyorsa açık rıza alır. Bu amaçla <a href="#/kvkk">aydınlatma metni</a> örneğini kullanabilir.</li>
      <li>Sisteme yalnızca amaçla bağlantılı ve ölçülü veri girer; özel nitelikli kişisel veri (sağlık, din, biyometrik vb.) girmez.</li>
      <li>Kullanıcı hesaplarını (öğretmen şifreleri, karne bağlantıları, PIN'ler) güvenli şekilde yönetir; ayrılan personelin hesabını kapatır.</li>
      <li>Kendi VERBİS ve diğer yasal yükümlülüklerini yerine getirir.</li>
    </ol>
    <h2>4. Denetim</h2>
    <p>Veri Sorumlusu, Ayarlar → Erişim kaydı bölümünden kurumundaki giriş, değişiklik ve veri görüntüleme işlemlerini izleyebilir; makul talepler üzerine Veri İşleyen alınan tedbirler hakkında yazılı bilgi verir.</p>
    <h2>5. Süre ve fesih</h2>
    <p>Sözleşme, kurum hesabı açık kaldığı sürece yürürlükte kalır. Hesap silindiğinde kendiliğinden sona erer; gizlilik ve silme yükümlülükleri sona erdikten sonra da devam eder.</p>
    <h2>Ek-1: Teknik ve idari tedbirler</h2>
    <ul>
      <li>Tüm bağlantılar HTTPS ile şifrelidir; sunucu yalnızca şifreli ağ tüneli üzerinden erişilebilir, yerel ağa kapalıdır.</li>
      <li>Şifreler geri döndürülemez biçimde (scrypt, rastgele tuz) saklanır; oturumlar 7 gün sonra sona erer, “tüm cihazlardan çıkış” yapılabilir.</li>
      <li>Her kurum yalnızca kendi verisine erişebilir (otomatik testlerle doğrulanır); öğretmen ve yönetici rolleri ayrıdır.</li>
      <li>Giriş denemeleri, hesap açma ve herkese açık uçlar hız sınırlamasıyla korunur; istek boyutları sınırlıdır.</li>
      <li>Tarayıcı güvenlik başlıkları (içerik güvenlik politikası, çerçeve engeli, HSTS) uygulanır; yüklenen dosyalar yalıtılmış olarak sunulur.</li>
      <li>Giriş, değişiklik ve veri görüntüleme işlemleri erişim kaydına yazılır (1 yıl saklanır).</li>
      <li>Öğrenci karne bağlantıları tahmin edilemez, 1 yıl geçerlidir ve yenilenerek iptal edilebilir; sonuç sorgulama öğrenciye özel PIN ile yapılır.</li>
      <li>Veritabanı her gün yedeklenir (14 gün saklanır).</li>
    </ul>
    <p class="mute small">Taraflar: Veri Sorumlusu — kurum hesabını açan kurum (onay tarihi ve kurum bilgileri sistemde kayıtlıdır). Veri İşleyen — ${OPERATOR.name}, ${OPERATOR.address}, ${OPERATOR.email}.</p>
  </div>`;
}

export function OnBilgi() {
  const pct = Math.round((OPERATOR.stopaj || 0.17) * 100);
  return html`<div class="doc">
    <h1>Ön Bilgilendirme Formu ve Lisans Koşulları</h1>
    <p class="mute small">Son güncelleme: 01.12.2026 (2)</p>
    <p>Bu form, 6502 sayılı Tüketicinin Korunması Hakkında Kanun ve Mesafeli Sözleşmeler Yönetmeliği uyarınca sözleşme kurulmadan önce bilgilendirme amacıyla sunulur.</p>
    <h2>1. Satıcı</h2>
    <p>${OPERATOR.name}<br/>Adres: ${OPERATOR.address}<br/>Telefon: ${OPERATOR.contact || '[telefon]'}<br/>E-posta: ${OPERATOR.email}</p>
    <h2>2. Ürün</h2>
    <p>NetSınav deneme sınavı ve optik okuma bilgisayar programının 1 yıllık kullanım lisansı. Bireysel lisans: tek öğretmen hesabı, sınırsız optik okuma ve tüm özellikler. Kurum lisansı: satın alınan şube sayısı kadar şube, şube başına ${OPERATOR.kurumUsers || 10} öğretmen hesabı, sınırsız optik okuma ve tüm özellikler. Program internet tarayıcısında çalışır; internet bağlantısı gerekir.</p>
    <h2>3. Fiyat</h2>
    <p>Bireysel lisans: yıllık ${OPERATOR.bireysel || 400} TL. Kurum lisansı: şube başına yıllık ${OPERATOR.price || 800} TL (tüm vergiler dahil). Ek ücret yoktur. Bedel, satıcının kendi yazdığı bilgisayar programının lisans bedeli olduğundan Gelir Vergisi Kanunu md. 18 kapsamındadır ve fatura düzenlenmez. Okul veya kurum ödüyorsa ödeme gider pusulasıyla yapılır: kurumlara indirimli fiyat uygulanır: şube başına gider pusulası tutarı ${(Math.round((OPERATOR.kurumPrice || 720) / (1 - (OPERATOR.stopaj || 0.17)) * 100) / 100).toLocaleString('tr-TR')} TL'dir, bunun %${pct}'si gelir vergisi stopajı olarak kurumca vergi dairesine ödenir, ${OPERATOR.kurumPrice || 720} TL'si satıcının hesabına yatırılır. Kurum, gider pusulasının imzalı örneğini ödemeden sonra en geç 40 gün içinde programa yükler ya da bu süre içinde satıcıyla iletişime geçer. Belge yüklenmezse lisans, belge yüklenene kadar askıya alınır.</p>
    <h2>4. Ödeme ve teslim</h2>
    <p>Ödeme, satın alma ekranında gösterilen banka hesabına havale veya EFT ile, açıklamaya sipariş kodu yazılarak yapılır. Ödeme satıcının hesabına geçtiği gün (en geç 2 iş günü içinde) lisans kurum hesabına tanımlanır; süre o andan başlar, mevcut lisans varsa üzerine eklenir.</p>
    <h2>5. Lisans koşulları</h2>
    <p>Lisans devredilemez, kiralanamaz ve başka kurumlarla paylaşılamaz. Yazılım üzerindeki tüm haklar satıcıya aittir. Kopyalama, tersine mühendislik ve lisans kısıtlarını aşmaya yönelik girişimler yasaktır; bu durumda lisans iade yapılmaksızın sona erdirilebilir. Satıcı hizmetin kesintisiz olacağını taahhüt etmez; planlı bakımlar önceden duyurulur. Kişisel verilerin işlenmesi Veri İşleme Sözleşmesi'ne tabidir.</p>
    <h2>6. Cayma hakkı</h2>
    <p>Lisans, onayınızla hemen kullanıma açılan dijital içeriktir. Mesafeli Sözleşmeler Yönetmeliği md. 15/1-(ğ) gereğince lisans tanımlandıktan sonra cayma hakkı kullanılamaz. Lisans tanımlanmadan önce siparişinizi iptal ederseniz ödediğiniz tutar 14 gün içinde aynı hesaba iade edilir.</p>
    <h2>7. Şikâyet ve itiraz</h2>
    <p>Şikâyetlerinizi yukarıdaki iletişim bilgilerinden iletebilirsiniz. Uyuşmazlıklarda, Ticaret Bakanlığınca ilan edilen parasal sınırlar içinde tüketici hakem heyetlerine, bu sınırları aşan durumlarda tüketici mahkemelerine başvurabilirsiniz.</p>
  </div>`;
}
