import os
import django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'aarx.settings')
django.setup()

from prescription.models import Store, Prescription, PrescriptionTargetStore
from django.db.models import Q
from django.contrib.gis.db.models.functions import Distance
from django.contrib.gis.measure import D
from django.db.models import Exists, OuterRef, Subquery, IntegerField

store = Store.objects.get(name="Karan")

target_ids = list(PrescriptionTargetStore.objects.filter(store=store).values_list('prescription_id', flat=True))

prescriptions = Prescription.objects.filter(
    Q(id__in=target_ids) |
    (
        Q(latitude__isnull=False) & 
        Q(longitude__isnull=False) &
        Q(uploaded_at__gte=store.created_at)
    )
).order_by('-uploaded_at')

if store.geohash:
    prescriptions = prescriptions.filter(
        Q(id__in=target_ids) |
        Q(geohash__startswith=store.geohash[:4])
    )

prescriptions = prescriptions.annotate(
    distance=Distance('location', store.location)
)

prescriptions = prescriptions.filter(
    Q(id__in=target_ids) | 
    Q(location__distance_lte=(store.location, 15000))
).distinct().select_related('user')

print("Final query:")
print(prescriptions.query)

print("\nResults count:", prescriptions.count())
for p in prescriptions:
    print(f" - rx {p.id} at {p.uploaded_at}")
