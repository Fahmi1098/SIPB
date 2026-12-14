<?php
require 'cek_login.php';
require 'koneksi.php';

if (!isset($_GET['id'])) {
    http_response_code(400);
    die('ID transaksi tidak ditemukan.');
}

$id_transaksi = (int) $_GET['id'];

// Ambil header transaksi.
$stmt_header = $pdo->prepare("SELECT * FROM transaksi_keluar WHERE id = ? LIMIT 1");
$stmt_header->execute([$id_transaksi]);
$header = $stmt_header->fetch(PDO::FETCH_ASSOC);

if (!$header) {
    http_response_code(404);
    die('Transaksi tidak ditemukan.');
}

// Ambil seluruh detail dan kategori barang.
$stmt_detail = $pdo->prepare("
    SELECT
        d.jumlah,
        d.nomor_awal,
        d.nomor_dus,
        b.nama_barang,
        b.merk,
        b.tipe,
        b.satuan,
        LOWER(COALESCE(k.nama_kategori, '')) AS kategori
    FROM detail_barang_keluar d
    JOIN barang b ON b.id = d.barang_id
    LEFT JOIN kategori k ON k.id = b.kategori_id
    WHERE d.transaksi_keluar_id = ?
    ORDER BY d.id ASC
");
$stmt_detail->execute([$id_transaksi]);
$semua_detail = $stmt_detail->fetchAll(PDO::FETCH_ASSOC);

$details_regular = [];
$details_kuasi = [];
foreach ($semua_detail as $detail) {
    if (strpos($detail['kategori'], 'kuasi') !== false) {
        $details_kuasi[] = $detail;
    } else {
        $details_regular[] = $detail;
    }
}

if (count($details_kuasi) === 0) {
    // Pengaman: halaman khusus ini hanya untuk transaksi yang memiliki barang kuasi.
    header('Location: cetak_dokumen.php?id=' . $id_transaksi . '&jenis=bast');
    exit;
}

// Terbilang untuk tanggal.
function penyebut_bast_kuasi($nilai) {
    $nilai = abs((int) $nilai);
    $huruf = ['', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Delapan', 'Sembilan', 'Sepuluh', 'Sebelas'];

    if ($nilai < 12) {
        return ' ' . $huruf[$nilai];
    }
    if ($nilai < 20) {
        return penyebut_bast_kuasi($nilai - 10) . ' Belas';
    }
    if ($nilai < 100) {
        return penyebut_bast_kuasi((int) floor($nilai / 10)) . ' Puluh' . penyebut_bast_kuasi($nilai % 10);
    }
    if ($nilai < 200) {
        return ' Seratus' . penyebut_bast_kuasi($nilai - 100);
    }
    if ($nilai < 1000) {
        return penyebut_bast_kuasi((int) floor($nilai / 100)) . ' Ratus' . penyebut_bast_kuasi($nilai % 100);
    }
    if ($nilai < 2000) {
        return ' Seribu' . penyebut_bast_kuasi($nilai - 1000);
    }
    if ($nilai < 1000000) {
        return penyebut_bast_kuasi((int) floor($nilai / 1000)) . ' Ribu' . penyebut_bast_kuasi($nilai % 1000);
    }
    return (string) $nilai;
}

function terbilang_bast_kuasi($nilai) {
    return trim(penyebut_bast_kuasi($nilai));
}

$timestamp = strtotime($header['tanggal_keluar'] . ' 12:00:00');
$hari_array = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
$nama_bulan = [
    1 => 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];
$nama_hari = $hari_array[(int) date('w', $timestamp)];
$tanggal_huruf = ucfirst(strtolower(terbilang_bast_kuasi((int) date('j', $timestamp))));
$tahun_huruf = ucfirst(strtolower(terbilang_bast_kuasi((int) date('Y', $timestamp))));

function e_bast_kuasi($value) {
    return htmlspecialchars((string) ($value ?? ''), ENT_QUOTES, 'UTF-8');
}
?>
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>BAST Barang Kuasi - Transaksi #<?= $id_transaksi; ?></title>
    <style>
        @page { size: A4 portrait; margin: 0; }
        * { box-sizing: border-box; }
        body {
            margin: 0;
            padding: 18px 0;
            background: #e8e8e8;
            color: #000;
            font-family: "Times New Roman", Times, serif;
        }
        .kertas {
            width: 21cm;
            min-height: 29.7cm;
            margin: 0 auto;
            padding: 1.05cm 1.15cm 1.5cm;
            background: #fff;
            box-shadow: 0 0 8px rgba(0,0,0,.18);
        }
        .judul {
            margin: 0 0 22px;
            text-align: center;
            font-size: 12pt;
            line-height: 1.18;
            font-weight: bold;
        }
        .pembuka {
            margin: 0 0 38px;
            font-size: 10.5pt;
            line-height: 1.25;
            text-align: left;
        }
        .tabel-kuasi {
            width: 100%;
            border-collapse: collapse;
            table-layout: fixed;
            margin: 0;
        }
        .tabel-kuasi th,
        .tabel-kuasi td {
            border: 1px solid #000;
            padding: 1px 3px;
            font-size: 9pt;
            line-height: 1.08;
            text-align: center;
            vertical-align: middle;
            overflow-wrap: anywhere;
        }
        .tabel-kuasi th { font-weight: bold; }
        .tabel-kuasi td.nama-barang { text-align: left; }
        .tabel-kuasi .nomor-kolom td { font-weight: bold; }
        .ketentuan {
            margin: 25px 0 0 47px;
            font-size: 10.5pt;
            line-height: 1.25;
            text-align: justify;
        }
        .ketentuan ol {
            margin: 0;
            padding-left: 22px;
        }
        .ketentuan li { padding-left: 2px; margin: 0; }
        .ttd {
            width: 100%;
            margin-top: 26px;
            border-collapse: collapse;
            table-layout: fixed;
            text-align: center;
            page-break-inside: avoid;
        }
        .ttd td {
            width: 50%;
            padding: 0 4px;
            border: 0;
            font-size: 10.5pt;
            line-height: 1.2;
            vertical-align: top;
        }
        .ttd .ruang-ttd td { height: 86px; }
        .nama-penyerah {
            font-weight: bold;
            text-decoration: underline;
            white-space: nowrap;
        }
        .nip-penyerah { font-weight: bold; }
        .garis-penerima {
            display: inline-block;
            width: 210px;
            height: 1px;
            border-bottom: 2px dotted #000;
        }
        .dokumen-regular {
            page-break-after: always;
        }
        .kop {
            width: 100%;
            margin-bottom: 8px;
            border-collapse: collapse;
        }
        .kop td { border: 0; text-align: center; }
        .kop h4, .kop h3, .kop h2 { margin: 0; line-height: 1.2; }
        .garis-kop { border-bottom: 3px solid #000; margin-bottom: 20px; }
        .judul-regular {
            text-align: center;
            font-size: 14pt;
            font-weight: bold;
            text-decoration: underline;
            margin-bottom: 20px;
        }
        .tabel-regular {
            width: 100%;
            border-collapse: collapse;
            margin-top: 15px;
        }
        .tabel-regular th, .tabel-regular td {
            border: 1px solid #000;
            padding: 5px;
            font-size: 10pt;
            text-align: center;
        }
        .tabel-regular td.kiri { text-align: left; }
        @media print {
            body { padding: 0; background: #fff; }
            .kertas { margin: 0; box-shadow: none; }
            .no-print { display: none !important; }
            .dokumen-regular { page-break-after: always; }
        }
        @media screen and (max-width: 850px) {
            .kertas { width: 100%; min-height: 100vh; padding: 24px 18px; }
        }
    </style>
</head>
<body>
<?php if (count($details_regular) > 0): ?>
    <div class="kertas dokumen-regular">
        <table class="kop">
            <tr>
                <td style="width:15%">
                    <img src="logo_banten.png" style="width:90px;height:auto" alt="Logo Banten">
                </td>
                <td style="width:70%">
                    <h4>PEMERINTAH PROVINSI BANTEN</h4>
                    <h3>BADAN PENDAPATAN DAERAH</h3>
                    <h2>UPTD PENGELOLAAN PENDAPATAN DAERAH MALINGPING</h2>
                    <p>Jl. Baru Simpang - Beyeh Kec. Malingping<br>Email samsat.malingping.official@gmail.com Kode Pos. 42391</p>
                </td>
                <td style="width:15%"></td>
            </tr>
        </table>
        <div class="garis-kop"></div>
        <div class="judul-regular">BERITA ACARA SERAH TERIMA BARANG</div>
        <p style="font-size:11pt;line-height:1.5;text-align:justify">
            Pada Hari <b><?= e_bast_kuasi($nama_hari); ?></b> Tanggal <b><?= e_bast_kuasi($tanggal_huruf); ?></b>
            Bulan <b><?= e_bast_kuasi($nama_bulan[(int)date('n', $timestamp)]); ?></b>
            Tahun <b><?= e_bast_kuasi($tahun_huruf); ?></b>, telah dilakukan serah terima barang habis pakai
            dari Pengurus Barang ke <b><?= e_bast_kuasi($header['tujuan_ruangan'] ?? 'Umum'); ?></b>
            berupa barang-barang sebagai berikut:
        </p>
        <table class="tabel-regular">
            <thead>
                <tr>
                    <th style="width:5%">NO</th>
                    <th style="width:35%">NAMA BARANG</th>
                    <th style="width:20%">MEREK/TIPE</th>
                    <th style="width:10%">JUMLAH</th>
                    <th style="width:10%">SATUAN</th>
                    <th style="width:20%">KETERANGAN</th>
                </tr>
            </thead>
            <tbody>
            <?php $no = 1; foreach ($details_regular as $d): ?>
                <tr>
                    <td><?= $no++; ?></td>
                    <td class="kiri"><?= e_bast_kuasi($d['nama_barang']); ?></td>
                    <td><?= e_bast_kuasi(trim(($d['merk'] ?? '') . ' ' . ($d['tipe'] ?? ''))); ?></td>
                    <td><?= e_bast_kuasi($d['jumlah']); ?></td>
                    <td><?= e_bast_kuasi($d['satuan']); ?></td>
                    <td></td>
                </tr>
            <?php endforeach; ?>
            </tbody>
        </table>
        <p style="font-size:11pt;line-height:1.5;text-align:justify">
            Barang-barang tersebut diserahkan dalam kondisi baik dan siap digunakan sesuai dengan kebutuhan operasional.
            Demikian Berita Acara Serah Terima Barang ini dibuat untuk digunakan sebagaimana mestinya.
        </p>
        <table class="ttd" style="margin-top:50px">
            <tr><td>Yang Menyerahkan,</td><td>Yang Menerima,</td></tr>
            <tr class="ruang-ttd"><td></td><td></td></tr>
            <tr>
                <td>
                    <span class="nama-penyerah"><?= strtoupper(e_bast_kuasi($header['penyerah_nama'])); ?></span><br>
                    NIP : <?= e_bast_kuasi($header['penyerah_nip']); ?>
                </td>
                <td>
                    <span class="nama-penyerah"><?= strtoupper(e_bast_kuasi($header['penerima_nama'])); ?></span><br>
                    NIP : <?= e_bast_kuasi($header['penerima_nip']); ?>
                </td>
            </tr>
        </table>
    </div>
<?php endif; ?>

    <div class="kertas">
        <div class="judul">BERITA ACARA SERAH TERIMA BARANG<br>UPTD PPD MALINGPING</div>

        <p class="pembuka">
            Pada Hari <i><?= e_bast_kuasi($nama_hari); ?></i> Tanggal <i><?= e_bast_kuasi($tanggal_huruf); ?></i>
            Bulan <i><?= e_bast_kuasi($nama_bulan[(int)date('n', $timestamp)]); ?></i>
            Tahun <i><?= e_bast_kuasi($tahun_huruf); ?></i>,<br>
            Menyerahkan Barang dari Gudang UPTD PPD Malingping ke Bapenda :
        </p>

        <table class="tabel-kuasi">
            <colgroup>
                <col style="width:5%">
                <col style="width:14%">
                <col style="width:10%">
                <col style="width:27%">
                <col style="width:8%">
                <col style="width:10%">
                <col style="width:9%">
                <col style="width:17%">
            </colgroup>
            <thead>
                <tr>
                    <th>No</th>
                    <th>Jenis Barang</th>
                    <th>No Dus</th>
                    <th>No Rator</th>
                    <th>Merk</th>
                    <th>Jumlah</th>
                    <th>Satuan</th>
                    <th>Keterangan</th>
                </tr>
            </thead>
            <tbody>
                <tr class="nomor-kolom">
                    <td>1</td><td>2</td><td>3</td><td>4</td>
                    <td>5</td><td>6</td><td>7</td><td>8</td>
                </tr>
                <?php $no = 1; foreach ($details_kuasi as $d): ?>
                <tr>
                    <td><?= $no++; ?></td>
                    <td class="nama-barang"><?= e_bast_kuasi($d['nama_barang']); ?></td>
                    <td><?= e_bast_kuasi($d['nomor_dus']); ?></td>
                    <td><?= e_bast_kuasi($d['nomor_awal']); ?></td>
                    <td><?= e_bast_kuasi($d['merk']); ?></td>
                    <td><?= e_bast_kuasi($d['jumlah']); ?></td>
                    <td><?= e_bast_kuasi($d['satuan']); ?></td>
                    <td>Barang Kuasi</td>
                </tr>
                <?php endforeach; ?>
            </tbody>
        </table>

        <div class="ketentuan">
            <div>Dengan ketentuan sebagai berikut :</div>
            <ol>
                <li>Berita Acara Serah Terima SKPD Ini Sesuai Dengan Nomor Rator yang Tertera di Dalam Dus Atas Dasar Dokumentasi Penyerahan SKPD.;</li>
                <li>Tidak diperkenankan mengalihkan Atau dimanfaatkan yang Bukan Semestinya;</li>
                <li>Kasir Pelayanan yang Sudah Menerima SKPD Sesuai Poin 1 (Satu), bertanggung jawab atas segala kerusakan dan Kehilangan.</li>
            </ol>
        </div>

        <table class="ttd">
            <tr>
                <td><b>Yang Menyerahkan<br>Pengurus Barang Pembantu</b></td>
                <td><b>Yang Menerima<br>Kordinator Pelayanan</b></td>
            </tr>
            <tr class="ruang-ttd"><td></td><td></td></tr>
            <tr>
                <td>
                    <span class="nama-penyerah"><?= strtoupper(e_bast_kuasi($header['penyerah_nama'])); ?></span><br>
                    <span class="nip-penyerah">NIP : <?= e_bast_kuasi($header['penyerah_nip']); ?></span>
                </td>
                <td><span class="garis-penerima"></span></td>
            </tr>
        </table>
    </div>

    <div class="no-print" style="text-align:center;margin:18px">
        <button onclick="window.print()" style="padding:10px 24px;font-weight:bold;cursor:pointer">Cetak BAST</button>
        <button onclick="window.close()" style="padding:10px 24px;cursor:pointer">Tutup</button>
    </div>
</body>
</html>
