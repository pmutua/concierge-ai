import { useState } from "react";
import {
  Building2,
  Plus,
  Search,
  MapPin,
  BedDouble,
  Bath,
  Star,
  Edit,
  Trash2,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { useAuthStore } from "@/stores/auth";
import { api } from "@/api/client";
import { useApi } from "@/hooks/use-api";
import { cn } from "@/lib/utils";
import type {
  Property,
  PropertyType,
  ListingType,
  PropertyAvailability,
} from "@/lib/types";

const propertyTypes: { value: PropertyType; label: string }[] = [
  { value: "apartment", label: "Apartment" },
  { value: "house", label: "House" },
  { value: "studio", label: "Studio" },
  { value: "bedsitter", label: "Bedsitter" },
  { value: "townhouse", label: "Townhouse" },
  { value: "commercial", label: "Commercial" },
  { value: "land", label: "Land" },
];

const availabilityColors: Record<PropertyAvailability, string> = {
  available: "bg-emerald-100 text-emerald-700",
  reserved: "bg-amber-100 text-amber-700",
  rented: "bg-blue-100 text-blue-700",
  sold: "bg-gray-100 text-gray-700",
};

export default function Properties() {
  const tenant = useAuthStore((s) => s.tenant);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [listingFilter, setListingFilter] = useState<string>("all");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editProperty, setEditProperty] = useState<Property | null>(null);
  const [saving, setSaving] = useState(false);

  // Form state
  const [form, setForm] = useState({
    title: "",
    description: "",
    propertyType: "apartment" as PropertyType,
    listingType: "rent" as ListingType,
    bedrooms: 1,
    bathrooms: 1,
    price: 0,
    locationName: "",
    locationArea: "",
    amenities: "",
    agentPhone: "",
    featured: false,
  });

  const { data, status, refetch } = useApi<{ items: Property[]; total: number }>(
    tenant ? () => api.listProperties(tenant.id, {
      search: search || undefined,
      type: typeFilter !== "all" ? (typeFilter as PropertyType) : undefined,
      listing: listingFilter !== "all" ? (listingFilter as ListingType) : undefined,
    }) : null,
    [search, typeFilter, listingFilter],
  );

  const properties = data?.items ?? [];
  const loading = status === "loading";

  const openCreate = () => {
    setEditProperty(null);
    setForm({
      title: "", description: "", propertyType: "apartment", listingType: "rent",
      bedrooms: 1, bathrooms: 1, price: 0, locationName: "", locationArea: "",
      amenities: "", agentPhone: "", featured: false,
    });
    setDialogOpen(true);
  };

  const openEdit = (p: Property) => {
    setEditProperty(p);
    setForm({
      title: p.title,
      description: p.description ?? "",
      propertyType: p.propertyType,
      listingType: p.listingType,
      bedrooms: p.bedrooms,
      bathrooms: p.bathrooms,
      price: p.price,
      locationName: p.locationName,
      locationArea: p.locationArea ?? "",
      amenities: p.amenities.join(", "),
      agentPhone: p.agentPhone ?? "",
      featured: p.featured,
    });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!tenant) return;
    setSaving(true);
    try {
      const payload = {
        ...form,
        amenities: form.amenities.split(",").map((s) => s.trim()).filter(Boolean),
      };
      if (editProperty) {
        await api.updateProperty(tenant.id, editProperty.id, payload);
      } else {
        await api.createProperty(tenant.id, payload);
      }
      setDialogOpen(false);
      refetch();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!tenant || !confirm("Delete this property?")) return;
    await api.deleteProperty(tenant.id, id);
    refetch();
  };

  const formatPrice = (price: number, listing: ListingType) => {
    const str = `KES ${price.toLocaleString("en-KE")}`;
    return listing === "rent" ? `${str}/mo` : str;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Properties</h1>
          <p className="text-sm text-muted-foreground">{data?.total ?? 0} listings</p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" /> Add Property
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search properties..."
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="w-40"><SelectValue placeholder="Type" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Types</SelectItem>
            {propertyTypes.map((t) => (
              <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={listingFilter} onValueChange={setListingFilter}>
          <SelectTrigger className="w-32"><SelectValue placeholder="Listing" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="rent">For Rent</SelectItem>
            <SelectItem value="sale">For Sale</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Property Grid */}
      {loading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="animate-pulse">
              <CardContent className="h-48 p-6" />
            </Card>
          ))}
        </div>
      ) : properties.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <Building2 className="mb-4 h-12 w-12 text-muted-foreground" />
            <p className="text-muted-foreground">No properties yet. Add your first listing.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {properties.map((p) => (
            <Card key={p.id} className="group relative overflow-hidden">
              {p.featured && (
                <div className="absolute right-2 top-2 z-10">
                  <Star className="h-5 w-5 fill-amber-400 text-amber-400" />
                </div>
              )}
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between">
                  <CardTitle className="text-base leading-tight">{p.title}</CardTitle>
                </div>
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <MapPin className="h-3 w-3" />
                  {p.locationName}
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center gap-4 text-sm">
                  {p.bedrooms > 0 && (
                    <span className="flex items-center gap-1">
                      <BedDouble className="h-4 w-4" /> {p.bedrooms} BR
                    </span>
                  )}
                  <span className="flex items-center gap-1">
                    <Bath className="h-4 w-4" /> {p.bathrooms}
                  </span>
                  <Badge variant="outline" className="text-xs capitalize">{p.propertyType}</Badge>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-lg font-semibold">
                    {formatPrice(p.price, p.listingType)}
                  </span>
                  <Badge className={cn("text-xs", availabilityColors[p.availability])}>
                    {p.availability}
                  </Badge>
                </div>

                {p.amenities.length > 0 && (
                  <p className="text-xs text-muted-foreground line-clamp-1">
                    {p.amenities.slice(0, 3).join(" · ")}
                  </p>
                )}

                <div className="flex gap-2 opacity-0 transition-opacity group-hover:opacity-100">
                  <Button size="sm" variant="outline" onClick={() => openEdit(p)}>
                    <Edit className="mr-1 h-3 w-3" /> Edit
                  </Button>
                  <Button size="sm" variant="ghost" className="text-destructive" onClick={() => handleDelete(p.id)}>
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Create/Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editProperty ? "Edit Property" : "Add Property"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label>Title</Label>
              <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="2BR Apartment in Kilimani" />
            </div>
            <div className="grid gap-2">
              <Label>Description</Label>
              <Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Modern apartment with city views..." />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label>Property Type</Label>
                <Select value={form.propertyType} onValueChange={(v) => setForm({ ...form, propertyType: v as PropertyType })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {propertyTypes.map((t) => (
                      <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label>Listing Type</Label>
                <Select value={form.listingType} onValueChange={(v) => setForm({ ...form, listingType: v as ListingType })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="rent">For Rent</SelectItem>
                    <SelectItem value="sale">For Sale</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div className="grid gap-2">
                <Label>Bedrooms</Label>
                <Input type="number" min={0} value={form.bedrooms} onChange={(e) => setForm({ ...form, bedrooms: Number(e.target.value) })} />
              </div>
              <div className="grid gap-2">
                <Label>Bathrooms</Label>
                <Input type="number" min={0} value={form.bathrooms} onChange={(e) => setForm({ ...form, bathrooms: Number(e.target.value) })} />
              </div>
              <div className="grid gap-2">
                <Label>Price (KES)</Label>
                <Input type="number" min={0} value={form.price} onChange={(e) => setForm({ ...form, price: Number(e.target.value) })} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label>Location</Label>
                <Input value={form.locationName} onChange={(e) => setForm({ ...form, locationName: e.target.value })} placeholder="Argwings Kodhek Rd, Kilimani" />
              </div>
              <div className="grid gap-2">
                <Label>Area</Label>
                <Input value={form.locationArea} onChange={(e) => setForm({ ...form, locationArea: e.target.value })} placeholder="kilimani" />
              </div>
            </div>
            <div className="grid gap-2">
              <Label>Amenities (comma-separated)</Label>
              <Input value={form.amenities} onChange={(e) => setForm({ ...form, amenities: e.target.value })} placeholder="parking, gym, swimming pool" />
            </div>
            <div className="grid gap-2">
              <Label>Agent Phone</Label>
              <Input value={form.agentPhone} onChange={(e) => setForm({ ...form, agentPhone: e.target.value })} placeholder="+254700200003" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={saving || !form.title || !form.locationName || form.price <= 0}>
              {saving ? "Saving..." : editProperty ? "Update" : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
