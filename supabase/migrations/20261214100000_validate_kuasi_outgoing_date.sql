-- Enforce receipt-date availability for Kuasi items.
-- Ordinary items are already date-checked by sipb_fifo_allocate_detail().
-- This BEFORE INSERT guard closes the equivalent gap for the Kuasi batch ledger.

CREATE OR REPLACE FUNCTION public.sipb_validate_kuasi_outgoing_date()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tanggal date;
  v_tersedia bigint := 0;
  v_tanggal_pertama date;
  v_nama_barang text;
BEGIN
  SELECT tanggal_keluar
  INTO v_tanggal
  FROM public.transaksi_keluar
  WHERE id = NEW.transaksi_keluar_id;

  IF NOT FOUND OR v_tanggal IS NULL THEN
    RAISE EXCEPTION 'Tanggal transaksi Barang Keluar tidak ditemukan';
  END IF;

  IF NOT public.sipb_fifo_is_kuasi(NEW.barang_id) THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(SUM(sisa_lembar), 0)::bigint
  INTO v_tersedia
  FROM public.stok_kuasi
  WHERE barang_id = NEW.barang_id
    AND tanggal_masuk <= v_tanggal
    AND sisa_lembar > 0;

  IF v_tersedia < NEW.jumlah THEN
    SELECT MIN(tanggal_masuk)
    INTO v_tanggal_pertama
    FROM public.stok_kuasi
    WHERE barang_id = NEW.barang_id;

    SELECT nama_barang
    INTO v_nama_barang
    FROM public.barang
    WHERE id = NEW.barang_id;

    IF v_tanggal_pertama IS NULL THEN
      RAISE EXCEPTION
        'Barang Kuasi "%" belum memiliki catatan penerimaan batch sehingga tidak dapat dikeluarkan.',
        COALESCE(v_nama_barang, 'Tidak diketahui');
    ELSIF v_tanggal < v_tanggal_pertama THEN
      RAISE EXCEPTION
        'Pengeluaran ditolak: barang Kuasi "%" baru tersedia mulai %. Tanggal keluar yang dipilih %.',
        COALESCE(v_nama_barang, 'Tidak diketahui'),
        v_tanggal_pertama,
        v_tanggal;
    ELSE
      RAISE EXCEPTION
        'Stok Kuasi "%" yang tersedia pada tanggal % hanya % lembar; diminta % lembar.',
        COALESCE(v_nama_barang, 'Tidak diketahui'),
        v_tanggal,
        v_tersedia,
        NEW.jumlah;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.sipb_validate_kuasi_outgoing_date()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_sipb_validate_kuasi_outgoing_date
  ON public.detail_barang_keluar;

CREATE TRIGGER trg_sipb_validate_kuasi_outgoing_date
BEFORE INSERT ON public.detail_barang_keluar
FOR EACH ROW
EXECUTE FUNCTION public.sipb_validate_kuasi_outgoing_date();

COMMENT ON FUNCTION public.sipb_validate_kuasi_outgoing_date() IS
  'Rejects Kuasi Barang Keluar dated before eligible receipt batches or exceeding eligible batch quantity.';
