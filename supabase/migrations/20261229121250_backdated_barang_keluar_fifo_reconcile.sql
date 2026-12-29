CREATE OR REPLACE FUNCTION public.record_barang_keluar_reconciled(p_tanggal date, p_penyerah_nama text, p_penyerah_jabatan text, p_penyerah_nip text, p_penerima_nama text, p_penerima_jabatan text, p_penerima_nip text, p_tujuan_ruangan text, p_jenis_dokumen text, p_items jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_tx_id integer;
  v_detail_id integer;
  v_barang_id integer;
  v_total integer;
  v_stock integer;
  v_kategori text;
  v_historical integer;
  v_latest_kuasi_out date;
  v_batch record;
  v_take integer;
  v_remaining integer;
  v_start integer;
  v_end integer;
  v_prefix text;
  v_pad integer;
  v_awal text;
  v_akhir text;
  v_dus text;
  v_has_regular boolean := false;
  v_rebuild jsonb := NULL;
  v_audit_id bigint;
BEGIN
  IF NOT public.sipb_is_active_user() THEN
    RAISE EXCEPTION 'Akun SIPB tidak aktif';
  END IF;

  IF p_tanggal IS NULL THEN
    RAISE EXCEPTION 'Tanggal transaksi wajib diisi';
  END IF;
  IF COALESCE(trim(p_penyerah_nama),'') = '' THEN
    RAISE EXCEPTION 'Penyerah wajib diisi';
  END IF;
  IF COALESCE(trim(p_penerima_nama),'') = '' THEN
    RAISE EXCEPTION 'Penerima wajib diisi';
  END IF;
  IF COALESCE(trim(p_tujuan_ruangan),'') = '' THEN
    RAISE EXCEPTION 'Tujuan ruangan wajib diisi';
  END IF;
  IF p_items IS NULL OR jsonb_typeof(p_items) IS DISTINCT FROM 'array'
     OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Minimal satu barang harus dipilih';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_items) AS x
    WHERE COALESCE((x->>'barang_id')::integer,0) < 1
       OR COALESCE((x->>'jumlah')::integer,0) < 1
  ) THEN
    RAISE EXCEPTION 'Setiap item harus memiliki barang_id dan jumlah bilangan bulat positif.';
  END IF;

  -- Lock master item rows in ascending ID order to serialize simultaneous issues
  -- and avoid deadlocks when multiple goods are issued in one transaction.
  FOR v_barang_id,v_total IN
    SELECT (x->>'barang_id')::integer,SUM((x->>'jumlah')::integer)::integer
    FROM jsonb_array_elements(p_items) x
    GROUP BY (x->>'barang_id')::integer
    ORDER BY 1
  LOOP
    SELECT COALESCE(b.sisa,0),COALESCE(k.nama_kategori,b.kategori,'')
      INTO v_stock,v_kategori
    FROM public.barang b
    LEFT JOIN public.kategori k ON k.id=b.kategori_id
    WHERE b.id=v_barang_id
    FOR UPDATE OF b;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Barang ID % tidak ditemukan',v_barang_id;
    END IF;

    -- Any issue consumes today's remaining stock too, even when its document
    -- date is historical. Never allow the current master balance to go below 0.
    IF v_total > COALESCE(v_stock,0) THEN
      RAISE EXCEPTION 'Saldo akhir barang ID % tidak mencukupi. Sisa saat ini %, diminta %',
        v_barang_id,COALESCE(v_stock,0),v_total;
    END IF;

    IF lower(v_kategori) LIKE '%kuasi%' THEN
      -- Kuasi serial cursors are sequential, so do not insert before an already
      -- recorded later issue for the same item. This preserves printed serials.
      SELECT max(t.tanggal_keluar)
        INTO v_latest_kuasi_out
      FROM public.detail_barang_keluar d
      JOIN public.transaksi_keluar t ON t.id=d.transaksi_keluar_id
      WHERE d.barang_id=v_barang_id;

      IF v_latest_kuasi_out IS NOT NULL AND p_tanggal < v_latest_kuasi_out THEN
        RAISE EXCEPTION
          'Barang Kuasi ID % memiliki transaksi lebih akhir pada %. Tanggal mundur untuk Kuasi ditolak agar urutan nomor seri tidak berubah. Pisahkan barang Kuasi dari transaksi tanggal mundur.',
          v_barang_id,v_latest_kuasi_out;
      END IF;

      SELECT COALESCE(SUM(sisa_lembar),0)::integer
        INTO v_historical
      FROM public.stok_kuasi
      WHERE barang_id=v_barang_id
        AND tanggal_masuk<=p_tanggal
        AND sisa_lembar>0;

      IF v_historical < v_total THEN
        RAISE EXCEPTION 'Stok Kuasi barang ID % pada tanggal % hanya % lembar; diminta %',
          v_barang_id,p_tanggal,v_historical,v_total;
      END IF;
    ELSE
      v_has_regular := true;

      -- Match sipb_fifo_rebuild_internal() ordering:
      -- receipts on the issue date are available, but stock-opname events on
      -- that same date are processed after all outgoing transactions.
      SELECT (
        COALESCE((
          SELECT SUM(bm.jumlah)
          FROM public.barang_masuk bm
          WHERE bm.barang_id=v_barang_id
            AND bm.tanggal_masuk<=p_tanggal
        ),0)
        + COALESCE((
          SELECT SUM(o.selisih)
          FROM public.riwayat_opname o
          WHERE o.barang_id=v_barang_id
            AND o.selisih>0
            AND o.tanggal_opname<p_tanggal
        ),0)
        - COALESCE((
          SELECT SUM(abs(o.selisih))
          FROM public.riwayat_opname o
          WHERE o.barang_id=v_barang_id
            AND o.selisih<0
            AND o.tanggal_opname<p_tanggal
        ),0)
        - COALESCE((
          SELECT SUM(d.jumlah)
          FROM public.detail_barang_keluar d
          JOIN public.transaksi_keluar t ON t.id=d.transaksi_keluar_id
          WHERE d.barang_id=v_barang_id
            AND t.tanggal_keluar<=p_tanggal
            AND COALESCE(t.status,'AKTIF')='AKTIF'
        ),0)
      )::integer INTO v_historical;

      IF v_historical < v_total THEN
        RAISE EXCEPTION
          'Stok historis barang ID % pada tanggal % hanya % unit; diminta %. Periksa tanggal penerimaan, pengeluaran aktif, dan Stock Opname.',
          v_barang_id,p_tanggal,v_historical,v_total;
      END IF;
    END IF;
  END LOOP;

  INSERT INTO public.transaksi_keluar(
    tanggal_keluar,penyerah_nama,penyerah_jabatan,penyerah_nip,
    penerima_nama,penerima_jabatan,penerima_nip,tujuan_ruangan,jenis_dokumen,status
  )
  VALUES(
    p_tanggal,p_penyerah_nama,p_penyerah_jabatan,p_penyerah_nip,
    p_penerima_nama,p_penerima_jabatan,p_penerima_nip,p_tujuan_ruangan,
    COALESCE(NULLIF(trim(p_jenis_dokumen),''),'Nota Dinas'),'AKTIF'
  )
  RETURNING id INTO v_tx_id;

  -- Suppress the per-detail FIFO trigger. Standard goods are allocated once,
  -- chronologically, by the complete rebuild below.
  PERFORM set_config('sipb.fifo_rebuilding','on',true);

  FOR v_barang_id,v_total IN
    SELECT (x->>'barang_id')::integer,SUM((x->>'jumlah')::integer)::integer
    FROM jsonb_array_elements(p_items) x
    GROUP BY (x->>'barang_id')::integer
    ORDER BY 1
  LOOP
    SELECT COALESCE(k.nama_kategori,b.kategori,'')
      INTO v_kategori
    FROM public.barang b
    LEFT JOIN public.kategori k ON k.id=b.kategori_id
    WHERE b.id=v_barang_id;

    IF lower(v_kategori) LIKE '%kuasi%' THEN
      v_remaining:=v_total;

      FOR v_batch IN
        SELECT *
        FROM public.stok_kuasi
        WHERE barang_id=v_barang_id
          AND tanggal_masuk<=p_tanggal
          AND sisa_lembar>0
        ORDER BY tanggal_masuk,id
        FOR UPDATE
      LOOP
        EXIT WHEN v_remaining<=0;
        v_take:=LEAST(v_remaining,v_batch.sisa_lembar);
        v_start:=v_batch.digit_sekarang;
        v_end:=v_start+v_take-1;
        v_prefix:=COALESCE(v_batch.prefix_huruf,'');
        v_pad:=COALESCE(v_batch.panjang_digit,0);
        v_awal:=v_prefix||lpad(v_start::text,v_pad,'0');
        v_akhir:=v_prefix||lpad(v_end::text,v_pad,'0');

        INSERT INTO public.detail_barang_keluar(
          transaksi_keluar_id,barang_id,jumlah,nomor_awal,nomor_akhir,nomor_dus
        )
        VALUES(v_tx_id,v_barang_id,v_take,v_awal,v_akhir,v_batch.nomor_dus)
        RETURNING id INTO v_detail_id;

        INSERT INTO public.transaksi_kuasi_alokasi(
          transaksi_keluar_id,detail_barang_keluar_id,stok_kuasi_id,
          jumlah,digit_awal,digit_akhir
        )
        VALUES(v_tx_id,v_detail_id,v_batch.id,v_take,v_start,v_end);

        UPDATE public.stok_kuasi
        SET digit_sekarang=v_end+1,sisa_lembar=sisa_lembar-v_take
        WHERE id=v_batch.id;

        v_remaining:=v_remaining-v_take;
      END LOOP;

      IF v_remaining>0 THEN
        RAISE EXCEPTION 'Stok Kuasi barang ID % tidak mencukupi pada tanggal %',v_barang_id,p_tanggal;
      END IF;
    ELSE
      INSERT INTO public.detail_barang_keluar(transaksi_keluar_id,barang_id,jumlah)
      VALUES(v_tx_id,v_barang_id,v_total);
    END IF;
  END LOOP;

  UPDATE public.barang b
  SET terpakai=COALESCE(b.terpakai,0)+x.jumlah,
      sisa=COALESCE(b.sisa,0)-x.jumlah
  FROM (
    SELECT (j->>'barang_id')::integer id,SUM((j->>'jumlah')::integer)::integer jumlah
    FROM jsonb_array_elements(p_items) j
    GROUP BY (j->>'barang_id')::integer
  ) x
  WHERE b.id=x.id;

  IF v_has_regular THEN
    -- Keep the complete pre-rebuild state for audit; this insert and the rebuild
    -- are in the same transaction, so a failed reconciliation rolls everything back.
    INSERT INTO public.sipb_fifo_rebuild_audit(
      created_by,reason,layers_before,allocations_before,master_balances_before
    )
    VALUES(
      auth.uid(),
      format('Rebuild otomatis setelah Barang Keluar #%s bertanggal %s',v_tx_id,p_tanggal),
      COALESCE((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.id) FROM public.sipb_fifo_layers x),'[]'::jsonb),
      COALESCE((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.id) FROM public.sipb_fifo_allocations x),'[]'::jsonb),
      COALESCE((
        SELECT jsonb_agg(
          jsonb_build_object('barang_id',b.id,'sisa',b.sisa,'terpakai',b.terpakai)
          ORDER BY b.id
        )
        FROM public.barang b
        LEFT JOIN public.kategori k ON k.id=b.kategori_id
        WHERE NOT (lower(COALESCE(k.nama_kategori,b.kategori,'')) LIKE '%kuasi%')
      ),'[]'::jsonb)
    )
    RETURNING id INTO v_audit_id;

    v_rebuild:=public.sipb_fifo_rebuild_internal();

    IF COALESCE((v_rebuild->>'lapisan_estimasi')::integer,0)>0 THEN
      RAISE EXCEPTION
        'Rekonsiliasi FIFO membutuhkan % lapisan estimasi. Transaksi dibatalkan otomatis agar tidak menambah stok historis buatan.',
        (v_rebuild->>'lapisan_estimasi')::integer;
    END IF;

    UPDATE public.sipb_fifo_rebuild_audit
    SET rebuild_result=v_rebuild
    WHERE id=v_audit_id;
  ELSE
    PERFORM set_config('sipb.fifo_rebuilding','off',true);
  END IF;

  RETURN jsonb_build_object(
    'id',v_tx_id,
    'status','success',
    'fifo_rebuild',v_rebuild,
    'fifo_audit_id',v_audit_id
  );
END;
$function$


REVOKE ALL ON FUNCTION public.record_barang_keluar_reconciled(date,text,text,text,text,text,text,text,text,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_barang_keluar_reconciled(date,text,text,text,text,text,text,text,text,jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.correct_barang_keluar(p_transaksi_id integer, p_tanggal date, p_penyerah_nama text, p_penyerah_jabatan text, p_penyerah_nip text, p_penerima_nama text, p_penerima_jabatan text, p_penerima_nip text, p_tujuan_ruangan text, p_jenis_dokumen text, p_items jsonb, p_alasan text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_tx public.transaksi_keluar%ROWTYPE;
  v_details jsonb;
  v_old_data jsonb;
  v_new_data jsonb;
  v_result jsonb;
  v_new_id integer;
  v_actor_name text;
BEGIN
  IF NOT public.sipb_is_active_user() OR NOT public.sipb_is_admin() THEN
    RAISE EXCEPTION 'Hanya admin aktif yang dapat mengoreksi Barang Keluar';
  END IF;
  IF length(COALESCE(trim(p_alasan),'')) < 8
     OR length(COALESCE(trim(p_alasan),'')) > 500 THEN
    RAISE EXCEPTION 'Alasan koreksi wajib diisi minimal 8 karakter';
  END IF;

  SELECT * INTO v_tx
  FROM public.transaksi_keluar
  WHERE id = p_transaksi_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Transaksi Barang Keluar #% tidak ditemukan', p_transaksi_id;
  END IF;
  IF COALESCE(v_tx.status,'AKTIF') <> 'AKTIF' THEN
    RAISE EXCEPTION 'Hanya transaksi Barang Keluar yang masih aktif dapat dikoreksi';
  END IF;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object('detail',to_jsonb(d),'master_barang',to_jsonb(b))
    ORDER BY d.id
  ),'[]'::jsonb)
  INTO v_details
  FROM public.detail_barang_keluar d
  JOIN public.barang b ON b.id = d.barang_id
  WHERE d.transaksi_keluar_id = p_transaksi_id;
  v_old_data := jsonb_build_object('transaksi',to_jsonb(v_tx),'details',v_details);

  -- Any failure in the replacement rolls back both cancellation and stock restore.
  PERFORM public.cancel_barang_keluar(p_transaksi_id);

  v_result := public.record_barang_keluar_reconciled(
    p_tanggal,
    p_penyerah_nama,
    p_penyerah_jabatan,
    p_penyerah_nip,
    p_penerima_nama,
    p_penerima_jabatan,
    p_penerima_nip,
    p_tujuan_ruangan,
    p_jenis_dokumen,
    p_items
  );
  v_new_id := (v_result->>'id')::integer;
  IF v_new_id IS NULL THEN
    RAISE EXCEPTION 'Transaksi pengganti tidak menghasilkan ID yang valid';
  END IF;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object('detail',to_jsonb(d),'master_barang',to_jsonb(b))
    ORDER BY d.id
  ),'[]'::jsonb)
  INTO v_details
  FROM public.detail_barang_keluar d
  JOIN public.barang b ON b.id = d.barang_id
  WHERE d.transaksi_keluar_id = v_new_id;

  SELECT * INTO v_tx
  FROM public.transaksi_keluar
  WHERE id = v_new_id;
  v_new_data := jsonb_build_object('transaksi',to_jsonb(v_tx),'details',v_details);

  SELECT nama_lengkap INTO v_actor_name
  FROM public.user_profiles WHERE id = auth.uid();

  INSERT INTO public.sipb_transaction_audit (
    entity_type, entity_id, new_entity_id, action, reason,
    actor_id, actor_name, old_data, new_data
  )
  VALUES (
    'BARANG_KELUAR', p_transaksi_id, v_new_id, 'KOREKSI', trim(p_alasan),
    auth.uid(), v_actor_name, v_old_data, v_new_data
  );

  RETURN jsonb_build_object(
    'status','corrected',
    'old_id',p_transaksi_id,
    'new_id',v_new_id
  );
END;
$function$

