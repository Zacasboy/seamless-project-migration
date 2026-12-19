-- Apagar um conjunto (ou coleção) falhava com "Edit items only in draft":
-- ao apagar o pai, as peças são apagadas em cascata e o guarda já não encontra o pai
-- (estado NULL), por isso recusava. Se o pai já não existe, é uma cascata: deixa passar.
CREATE OR REPLACE FUNCTION public.editorial_item_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$ DECLARE parent_status text; parent_id uuid; parent_found boolean; BEGIN
 IF TG_OP='UPDATE' AND ((TG_TABLE_NAME='collection_items' AND to_jsonb(NEW)->>'collection_id' IS DISTINCT FROM to_jsonb(OLD)->>'collection_id') OR (TG_TABLE_NAME='editorial_outfit_items' AND to_jsonb(NEW)->>'outfit_id' IS DISTINCT FROM to_jsonb(OLD)->>'outfit_id')) THEN RAISE EXCEPTION 'Cannot move item between parents'; END IF;
 parent_id=CASE WHEN TG_TABLE_NAME='collection_items' THEN (COALESCE(to_jsonb(NEW),to_jsonb(OLD))->>'collection_id')::uuid ELSE (COALESCE(to_jsonb(NEW),to_jsonb(OLD))->>'outfit_id')::uuid END;
 IF TG_TABLE_NAME='collection_items' THEN SELECT status INTO parent_status FROM public.collections WHERE id=parent_id FOR UPDATE; ELSE SELECT status INTO parent_status FROM public.editorial_outfits WHERE id=parent_id FOR UPDATE; END IF;
 parent_found := FOUND;
 IF TG_OP='DELETE' AND NOT parent_found THEN RETURN OLD; END IF;
 IF parent_status IS DISTINCT FROM 'draft' THEN RAISE EXCEPTION 'Edit items only in draft'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; NEW.updated_at=clock_timestamp(); RETURN NEW;
END $function$;
