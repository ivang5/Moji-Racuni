"""
Paginacija lista: {"results": [...], "page": 2, "pageCount": 5, "count": 53}, 12 redova po strani.

COUNT i LIMIT/OFFSET se izvršavaju u bazi. Nepostojeća ili neispravna strana daje prvu stranu.
"""
from django.core.paginator import InvalidPage
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response

PAGE_SIZE = 12


class PagePagination(PageNumberPagination):
    page_size = PAGE_SIZE

    def paginate_queryset(self, queryset, request, view=None):
        self.request = request
        paginator = self.django_paginator_class(queryset, self.page_size)
        try:
            self.page = paginator.page(request.query_params.get(self.page_query_param, 1))
        except InvalidPage:
            self.page = paginator.page(1)
        return list(self.page)

    def get_paginated_response(self, data):
        return Response(
            {
                "results": data,
                "page": self.page.number,
                "pageCount": self.page.paginator.num_pages,
                "count": self.page.paginator.count,
            }
        )

    def get_paginated_response_schema(self, schema):
        return {
            "type": "object",
            "required": ["results", "page", "pageCount", "count"],
            "properties": {
                "results": schema,
                "page": {"type": "integer", "example": 2},
                "pageCount": {"type": "integer", "example": 5},
                "count": {"type": "integer", "example": 53},
            },
        }
