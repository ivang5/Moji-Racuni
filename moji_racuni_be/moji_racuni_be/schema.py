"""
OpenAPI šema (drf-spectacular): query parametri akcije se čitaju iz istog serializer-a kojim ih view
validira (QueryParamsMixin), pa se ne navode dvaput.
"""
from drf_spectacular.openapi import AutoSchema as SpectacularAutoSchema


class AutoSchema(SpectacularAutoSchema):
    def get_override_parameters(self):
        parameters = super().get_override_parameters()
        get_serializer_class = getattr(self.view, "get_query_serializer_class", None)
        serializer_class = get_serializer_class() if get_serializer_class else None
        if serializer_class is None:
            return parameters
        return [serializer_class, *parameters]
