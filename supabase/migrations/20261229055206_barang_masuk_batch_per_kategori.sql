-- Batch penerimaan barang berdasarkan satu kategori dan tanggal yang sama.
-- Setiap baris tetap memakai RPC penerimaan resmi agar saldo, Kuasi, dan FIFO
-- tetap diperbarui oleh mekanisme SIPB yang sudah berjalan.

CREATE OR REPLACE FUNCTION public.record_barang_masuk_batch(
  p_kategori_id integer,
  p_items jsonb,
  p_sumber_dana text,
  p_tanggal date,
  p_nama_penyerah text,
  p_nama_penerima text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_item jsonb;
  v_barang_id integer;
  v_jumlah bigint;
  v_harga numeric;
  v_kode_barang text;
  v_keterangan text;
  v_result jsonb;
  v_results jsonb := '[]'::jsonb;
  v_ids integer[] := ARRAY[]::integer[];
  v_count integer;
BEGIN
  IF NOT public.sipb_is_active_user() THEN
    RAISE EXCEPTION 'Akun SIPB tidak aktif';
  END IF;

  IF p_kategori_id IS NULL
     OR NOT EXISTS (SELECT 1 FROM public.kategori k WHERE k.id = p_kategori_id) THEN
    RAISE EXCEPTION 'Kategori barang wajib dipilih';
  END IF;

  IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Daftar barang masuk massal tidak valid';
  END IF;

  v_count := jsonb_array_length(p_items);
  IF v_count < 1 THEN
    RAISE EXCEPTION 'Pilih minimal satu barang dan isi jumlah masuknya';
  END IF;
  IF v_count > 100 THEN
    RAISE EXCEPTION 'Maksimal 100 jenis barang dalam satu batch';
  END IF;

  IF p_tanggal IS NULL THEN
    RAISE EXCEPTION 'Tanggal masuk wajib diisi';
  END IF;
  IF COALESCE(btrim(p_nama_penyerah), '') = '' THEN
    RAISE EXCEPTION 'Nama penyerah wajib diisi';
  END IF;
  IF COALESCE(btrim(p_nama_penerima), '') = '' THEN
    RAISE EXCEPTION 'Nama penerima wajib diisi';
  END IF;

  -- Validasi semua baris dahulu sebelum satu pun transaksi disimpan.
  FOR v_item IN
    SELECT x.value
    FROM jsonb_array_elements(p_items) AS x(value)
  LOOP
    IF jsonb_typeof(v_item) IS DISTINCT FROM 'object' THEN
      RAISE EXCEPTION 'Format salah satu baris barang tidak valid';
    END IF;

    IF COALESCE(v_item->>'barang_id', '') !~ '^[1-9][0-9]{0,9}$' THEN
      RAISE EXCEPTION 'Setiap baris harus memilih barang yang valid';
    END IF;
    v_barang_id := (v_item->>'barang_id')::integer;

    IF v_barang_id = ANY(v_ids) THEN
      RAISE EXCEPTION 'Barang yang sama hanya boleh dimasukkan satu kali dalam satu batch';
    END IF;
    v_ids := array_append(v_ids, v_barang_id);

    IF COALESCE(v_item->>'jumlah', '') !~ '^[1-9][0-9]{0,9}$' THEN
      RAISE EXCEPTION 'Jumlah masuk harus berupa bilangan bulat positif';
    END IF;
    v_jumlah := (v_item->>'jumlah')::bigint;
    IF v_jumlah > 2147483647 THEN
      RAISE EXCEPTION 'Jumlah barang melebihi batas yang didukung';
    END IF;

    IF COALESCE(v_item->>'harga_satuan', '') !~ '^[0-9]{1,16}([.][0-9]{1,4})?$' THEN
      RAISE EXCEPTION 'Harga satuan harus berupa angka nol atau lebih';
    END IF;
    v_harga := (v_item->>'harga_satuan')::numeric;
    IF v_harga > 9999999999999999.9999 THEN
      RAISE EXCEPTION 'Harga satuan melebihi batas yang didukung';
    END IF;

    v_keterangan := COALESCE(v_item->>'keterangan', '');
    IF length(v_keterangan) > 500 THEN
      RAISE EXCEPTION 'Keterangan setiap barang maksimal 500 karakter';
    END IF;
  END LOOP;

  -- Seluruh barang wajib masih aktif dan termasuk kategori yang dipilih.
  IF EXISTS (
    SELECT 1
    FROM unnest(v_ids) AS selected(id)
    LEFT JOIN public.barang b
      ON b.id = selected.id
     AND b.kategori_id = p_kategori_id
     AND COALESCE(b.is_archived, false) = false
    WHERE b.id IS NULL
  ) THEN
    RAISE EXCEPTION 'Ada barang yang tidak aktif atau bukan bagian dari kategori yang dipilih. Tidak ada transaksi yang disimpan.';
  END IF;

  -- Urutkan berdasarkan ID agar penguncian stok lebih konsisten saat ada
  -- penerimaan bersamaan dari pengguna lain.
  FOR v_item IN
    SELECT x.value
    FROM jsonb_array_elements(p_items) AS x(value)
    ORDER BY (x.value->>'barang_id')::integer
  LOOP
    v_barang_id := (v_item->>'barang_id')::integer;

    SELECT NULLIF(btrim(b.kode_barang), '')
      INTO v_kode_barang
    FROM public.barang b
    WHERE b.id = v_barang_id
      AND b.kategori_id = p_kategori_id
      AND COALESCE(b.is_archived, false) = false;

    v_jumlah := (v_item->>'jumlah')::bigint;
    v_harga := (v_item->>'harga_satuan')::numeric;
    v_keterangan := NULLIF(btrim(v_item->>'keterangan'), '');

    v_result := public.record_barang_masuk(
      v_barang_id,
      v_kode_barang,
      p_kategori_id,
      NULL::text,
      NULL::text,
      NULL::text,
      v_jumlah::integer,
      v_harga,
      p_sumber_dana,
      p_tanggal,
      p_nama_penyerah,
      p_nama_penerima,
      v_keterangan,
      NULLIF(btrim(v_item->>'nomor_dus'), ''),
      NULLIF(btrim(v_item->>'nomor_awal'), ''),
      NULLIF(btrim(v_item->>'nomor_akhir'), '')
    );

    v_results := v_results || jsonb_build_array(
      jsonb_build_object(
        'id', (v_result->>'id')::integer,
        'barang_id', v_barang_id,
        'jumlah', v_jumlah,
        'is_kuasi', COALESCE((v_result->>'is_kuasi')::boolean, false)
      )
    );
  END LOOP;

  RETURN jsonb_build_object(
    'status', 'success',
    'count', v_count,
    'items', v_results
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.record_barang_masuk_batch(integer, jsonb, text, date, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_barang_masuk_batch(integer, jsonb, text, date, text, text)
  TO authenticated;

COMMENT ON FUNCTION public.record_barang_masuk_batch(integer, jsonb, text, date, text, text)
  IS 'Menyimpan beberapa Barang Masuk dalam satu kategori dan tanggal secara atomik, dengan tetap memakai RPC penerimaan resmi per barang.';
