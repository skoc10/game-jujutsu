import type { FoeKind } from './traps';
import type { BossKind } from './bosses';

/** The hunter's book: what is known about each blight. An entry opens once one has been put down. */
export interface BookEntry {
  kind: FoeKind | BossKind;
  name: string;
  /** What it looks like and where it comes from. */
  text: string;
  attacks: string[];
  drops: string;
}

export const book: BookEntry[] = [
  { kind: 'imp', name: 'İblis', text: 'Kambur, tek gözlü, kısa boylu. Yuvalardan sürüyle çıkar.', attacks: ['Pençe: yakından hızlı vuruş'], drops: 'Parşömen ya da iksir; bazen hiçbir şey' },
  { kind: 'stalker', name: 'Sinsi', text: 'İnce, yeşil dikenli. İblislerin en hızlısı.', attacks: ['Atılma: çok kısa hazırlıkla vurur, hemen yenisine geçer'], drops: 'Parşömen ya da iksir' },
  { kind: 'spitter', name: 'Tüküren', text: 'Boğazı şiş, sarı bir kese taşır.', attacks: ['Tükürük: uzaktan ağır ilerleyen bir top atar', 'Pençe'], drops: 'Parşömen ya da iksir' },
  { kind: 'brute', name: 'Dev', text: 'Göğsünde ocak gibi yanan bir ağız olan iri bir kütle.', attacks: ['Ezme: yavaş ama ağır tek vuruş'], drops: 'Parşömen; dörtte bir Nadir Parşömen' },
  { kind: 'bulwark', name: 'Duvar', text: 'Devlerin iki katı. Yürüyen bir taş yığını.', attacks: ['Ezme', 'Yer sarsma: kırmızı halka belirir, içindeysen ağır hasar'], drops: 'Parşömen; dörtte bir Nadir Parşömen' },
  { kind: 'maw', name: 'Ağız', text: 'Gövdesinin tamamı ardına kadar açık bir ağız. Elleri minicik, bacakları kısa ve hantal; yürürken neredeyse durur.', attacks: ['Üstüne atlama: uzaktan havalanır, durduğun yere düşer', 'Isırık: yakındaysan çenesini kapatır'], drops: 'Nadir Parşömen; beşte bir Kadim Parşömen' },
  { kind: 'lank', name: 'Sırık', text: 'İki insan boyunda, sıska. Kolları dizlerinin altına sarkar.', attacks: ['Uzun kol: dört metreden vurur; yanına girmeden menziline girmiş olursun'], drops: 'Nadir Parşömen; beşte bir Kadim Parşömen' },
  { kind: 'golem', name: 'Çark', text: 'Eski bir makinenin çevresinde büyümüş lanet. Zırhı perçinli, göğsünde dönen bir göz var.', attacks: ['Cıvata: uzaktan ateş eder', 'Yer sarsma: halkayı gör, çekil', 'Yumruk'], drops: 'Nadir Parşömen; beşte bir Kadim Parşömen' },
  { kind: 'ember', name: 'Köz Laneti', text: 'Bacakları yok; alevden bir hale içinde süzülür.', attacks: ['Ateş topu: uzaktan', 'Yakma: yakından'], drops: 'Nadir Parşömen; beşte bir Kadim Parşömen' },
  { kind: 'frost', name: 'Buz Laneti', text: 'Yürüyen bir buz kırığı, başında dikenlerden bir taç.', attacks: ['Dokunuş: vurduğunda seni bir süre yavaşlatır'], drops: 'Nadir Parşömen; beşte bir Kadim Parşömen' },
  { kind: 'wild', name: 'Vahşi Ruh', text: 'Henüz kimseye bağlanmamış bir ruh. Lanet değildir, ama öyle dövüşür.', attacks: ['Hamle', 'Ruh topu: ara sıra uzaktan'], drops: 'Yenilince evcilleşir; Nadir ya da Kadim Parşömen' },
  { kind: 'shade', name: 'Yadigâr Koruyucusu', text: 'İnsan biçimli, soluk maskeli. Taş yuvalarda yadigârların başında bekler.', attacks: ['Seri vuruş', 'Yer sarsma', 'Gölge oku: uzaktan'], drops: 'Lanet Yadigârı ve Kadim Parşömen' },
  { kind: 'pyre', name: 'Pyre · Közlenen Lanet', text: 'Köyü yakan yangından geriye kalan. İlk büyük lanet.', attacks: ['Ağır vuruş', 'Yer sarsma'], drops: 'Kadim ve Nadir Parşömen; yenilince ekibe katılabilir' },
  { kind: 'vesper', name: 'Vesper · Biçimsiz', text: 'Şapelde dua edenlerin korkusundan doğdu. Yüzü yerinde durmaz.', attacks: ['Hızlı vuruş', 'Yer sarsma'], drops: 'Kadim ve Nadir Parşömen; yenilince ekibe katılabilir' },
  { kind: 'hrimm', name: 'Hrimm · Donmuş Çoban', text: 'Sürüsünü arayan buzdan bir dev. Vadiyi dondurarak onları saklamaya çalışıyor.', attacks: ['Buz dokunuşu: yavaşlatır', 'Yer sarsma', 'Buz oku'], drops: 'Kadim ve Nadir Parşömen; yenilince ekibe katılabilir' },
  { kind: 'morrow', name: 'Morrow · Boğulan', text: 'Mühür yapılırken suya bırakılan ilk avcıların öfkesi.', attacks: ['Seri vuruş', 'Sık yer sarsma', 'Çamur topu'], drops: 'Kadim ve Nadir Parşömen; yenilince ekibe katılabilir' },
  { kind: 'aurel', name: 'Aurel · Ruhların Çobanı', text: 'Çağrılıp geri gönderilmeyen her ruhun bekçisi. Lanet değil; yargıç.', attacks: ['Üstüne atlama', 'Yer sarsma', 'Işık oku', 'Çok hızlı vuruş'], drops: 'Kadim ve Nadir Parşömen; yenilince ekibe katılabilir' },
  { kind: 'eidolon', name: 'Eidolon · Aynadaki', text: 'İllüzyon Evreninin efendisi. Vadiyi, okulu ve mührü bir aynada düşleyen şey. Senin yüzünü takınır.', attacks: ['Üstüne atlama: çok sık', 'Yer sarsma', 'Ayna oku', 'En hızlı vuruş'], drops: 'Hikâyenin gerçek sonu' },
  { kind: 'malgrim', name: 'Malgrim · Taçsız Hükümdar', text: 'Okulun ilk hocası. Kapıyı tutmak için yadigârları yuttu ve kapının kendisi oldu. En güçlü lanet.', attacks: ['Hepsi: vuruş, sık yer sarsma, kızıl ok'], drops: 'Arkasındaki aynaya açılan kapı' },
];

/** The story so far, a chapter for each hunt reached. */
export const chapters: { title: string; text: string }[] = [
  { title: 'I · Okulun Gölgesi', text: 'Cücesi Okulu dağın tepesinde durur ve aşağıdaki vadiye bakar. Avcılar orada yetişir; işleri, yuvalara kapatılmış lanetleri yuvada tutmaktır. Kimse yuvaları kimin, neden yaptığını sormaz. Hoca Thorne sorana bir görev daha verir.' },
  { title: 'II · Yanan Köy', text: 'Pyre düştüğünde köyün külleri soğumadı. Şapelde ikinci bir lanet kıpırdadı. Thorne ilk kez sustu: "Biri ölünce öbürü uyanıyor. Bu bir sıra." Kimin sırası olduğunu söylemedi.' },
  { title: 'III · Buz', text: 'İki büyük lanet gidince vadi bir gecede dondu. Yaşlı avcılar buna Buz Diyarı der ve çocukken bir kez gördüklerini anlatır. Demek ki bu daha önce de oldu. Demek ki daha önce de biri bu sırayı sonuna kadar yürüdü.' },
  { title: 'IV · Su', text: 'Buz çözüldü, su çekilmedi. Sazlıkta bulduğun eski okul rozetleri paslıydı. Morrow konuştu: "Bizi suya onlar bıraktı. Mühür bir duvar değil, bir kuyu. Dibinde biz varız." Lanetler, avcıların döktüğü öz enerjisinden doğuyordu.' },
  { title: 'V · Ruhlar', text: 'Perde inceldi. Aurel seni kapısında yargıladı: çağırdığın her ruh, geri göndermediğin bir borçtu. Okulun gücü borçla büyümüştü. Ve borcu her kuşakta bir kişi ödüyordu.' },
  { title: 'VI · Taçsız Hükümdar', text: 'Malgrim okulun ilk hocasıydı. Kapıyı tutmak için yadigârları yuttu, lanet oldu ve tahtında bekledi. Onu yenen, yadigârları taşır. Onu yenen, kapıyı tutar. Thorne bunu baştan beri biliyordu; seni bunun için yetiştirdi.' },
  { title: 'VII · Ayna', text: 'Tahtın arkasında bir ayna vardı ve içinde aynı vadi, aynı okul, aynı sen. Hangi taraf yansımaydı? Eidolon güldü: "Kapıyı tutan her nöbetçi buraya gelir. Hepsi aynı soruyu sorar." Cevabı yumruğunla vereceksin.' },
];
