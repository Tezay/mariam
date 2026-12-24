from marshmallow import EXCLUDE, Schema, fields, validate


class ImportFileSchema(Schema):
    id = fields.Str(required=True)
    columns = fields.List(fields.Str(), required=True)


class MenuImportSchema(ImportFileSchema):
    suggested_mapping = fields.Dict(
        keys=fields.Str(), values=fields.Int(), required=True,
        metadata={'description': "Column to category id"},
    )


class MenuImportInputSchema(Schema):
    class Meta:
        unknown = EXCLUDE
    column_mapping = fields.Dict(
        keys=fields.Str(), values=fields.Int(), required=True,
        metadata={'description': "Column to category id, without the columns to ignore"},
    )
    start_date = fields.Date(
        required=True, metadata={'description': "The day of the first row; each row is the next day"}
    )


class ImportedItemSchema(Schema):
    category_id = fields.Int(required=True)
    name = fields.Str(required=True)
    tags = fields.List(fields.Str(), required=True)
    certifications = fields.List(fields.Str(), required=True)


class ImportedMenuSchema(Schema):
    date = fields.Date(required=True)
    items = fields.List(fields.Nested(ImportedItemSchema), required=True)
    has_duplicate = fields.Bool(required=True, metadata={'description': "The day has a menu"})


class MenuImportPreviewSchema(Schema):
    menus = fields.List(fields.Nested(ImportedMenuSchema), required=True)


class MenuImportResultSchema(Schema):
    imported_count = fields.Int(required=True)
    replaced_count = fields.Int(required=True)


class DishImportSchema(ImportFileSchema):
    suggested_name_column = fields.Str(allow_none=True, required=True)
    is_catalog_export = fields.Bool(required=True)
    category_paths = fields.List(fields.Str(), required=True)
    known_categories = fields.Dict(keys=fields.Str(), values=fields.Int(), required=True)


class DishImportInputSchema(Schema):
    """Either any file, with name_column and category_id, or a Mariam export, which
    carries its categories and labels and only needs its categories mapped.
    """
    class Meta:
        unknown = EXCLUDE
    name_column = fields.Str(load_default=None, allow_none=True)
    tag_columns = fields.List(
        fields.Str(), load_default=list, metadata={'description': "Columns searched for labels"}
    )
    category_id = fields.Int(load_default=None, allow_none=True, validate=validate.Range(min=1))
    auto_detect_tags = fields.Bool(load_default=True)
    category_map = fields.Dict(
        keys=fields.Str(), values=fields.Str(), load_default=None, allow_none=True,
        metadata={'description': "File path to a category id, or 'create'"},
    )


class ImportedDishSchema(Schema):
    name = fields.Str(required=True)
    tags = fields.List(fields.Str(), required=True)
    certifications = fields.List(fields.Str(), required=True)
    is_duplicate = fields.Bool(required=True)
    category_path = fields.Str(metadata={'description': "From a Mariam export"})


class DishImportPreviewSchema(Schema):
    dishes = fields.List(fields.Nested(ImportedDishSchema), required=True)
    total = fields.Int(required=True)
    new_count = fields.Int(required=True)
    duplicate_count = fields.Int(required=True)
    categories_to_create = fields.List(fields.Str(), required=True)


class DishImportResultSchema(Schema):
    created_count = fields.Int(required=True)
    skipped_count = fields.Int(required=True)
