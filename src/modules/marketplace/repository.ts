import "server-only";
import { createClient } from "@/lib/supabase/server";
import { formatCpf } from "@/lib/cpf";
import { addDays, localDate } from "../availability/engine";
import type {
  Booking,
  BookingStatus,
  CustomerAddress,
  MarketplaceData,
  Professional,
  ServiceGroup,
  ServiceType,
} from "./types";

function emptyMarketplace(error: string): MarketplaceData {
  return {
    categories: [],
    serviceGroups: [],
    neighborhoods: [],
    professionals: [],
    schedules: [],
    busy: [],
    bookings: [],
    savedAddresses: [],
    favoriteIds: [],
    viewer: null,
    error,
  };
}

export async function loadMarketplace(): Promise<MarketplaceData> {
  const client = await createClient();
  if (!client)
    return emptyMarketplace("O Chamaí está temporariamente indisponível.");
  try {
    const {
      data: { user },
    } = await client.auth.getUser();
    if (user) {
      const { error } = await client.rpc("expire_pending_bookings");
      if (error) throw new Error("booking expiration");
    }
    const [
      categoryRows,
      serviceRows,
      regionRows,
      professionalServiceRows,
      scheduleRows,
      bookingRows,
      reviews,
      galleryRows,
      addressRows,
      favoriteRows,
      ownProfessional,
      ownProfile,
      ownCpf,
    ] = await Promise.all([
      client
        .from("service_categories")
        .select("id,label,description,sort_order")
        .eq("active", true)
        .order("sort_order"),
      client
        .from("service_types")
        .select("id,category_id,label,sort_order")
        .eq("active", true)
        .order("category_id")
        .order("sort_order"),
      client
        .from("administrative_regions")
        .select("name,sort_order")
        .eq("active", true)
        .order("sort_order"),
      client
        .from("professional_services")
        .select(
          "id,professional_id,service_type,title,description,price_cents,duration_minutes,buffer_minutes,status,professional_service_regions(region_name),professionals!inner(id,user_id,display_name,avatar_path,active)",
        )
        .order("title")
        .limit(1000),
      client.from("weekly_schedules").select("*").limit(1000),
      user
        ? client
            .from("bookings")
            .select("*")
            .order("starts_at", { ascending: false })
            .limit(200)
        : Promise.resolve({ data: [], error: null }),
      client.from("reviews").select("professional_id,rating").limit(1000),
      client
        .from("professional_service_gallery_images")
        .select("id,professional_service_id,storage_path,sort_order")
        .order("sort_order")
        .order("created_at")
        .limit(6000),
      user
        ? client
            .from("customer_addresses")
            .select(
              "id,label,address,neighborhood,latitude,longitude,notes,is_default",
            )
            .order("is_default", { ascending: false })
            .order("updated_at", { ascending: false })
            .limit(10)
        : Promise.resolve({ data: [], error: null }),
      user
        ? client
            .from("customer_favorites")
            .select("professional_service_id")
            .limit(1000)
        : Promise.resolve({ data: [], error: null }),
      user
        ? client
            .from("professionals")
            .select(
              "id,professional_subscriptions(status,trial_ends_at,current_period_ends_at,stripe_customer_id,stripe_subscription_id)",
            )
            .eq("user_id", user.id)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      user
        ? client
            .from("user_profiles")
            .select("first_name,last_name,birth_date,phone")
            .eq("id", user.id)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      user
        ? client.rpc("get_my_cpf")
        : Promise.resolve({ data: null, error: null }),
    ]);
    if (
      categoryRows.error ||
      serviceRows.error ||
      regionRows.error ||
      professionalServiceRows.error ||
      scheduleRows.error ||
      bookingRows.error ||
      reviews.error ||
      galleryRows.error ||
      addressRows.error ||
      favoriteRows.error ||
      ownProfessional.error ||
      ownProfile.error ||
      ownCpf.error
    )
      throw new Error("database");

    // A assinatura usa professional_id como chave primária: a relação é 1:1.
    const subscription = ownProfessional.data
      ?.professional_subscriptions as unknown as
      | {
          status: "trial" | "active" | "cancelled";
          trial_ends_at: string;
          current_period_ends_at: string | null;
        }
      | null
      | undefined;
    const viewer = user
      ? {
          id: user.id,
          name: String(
            [ownProfile.data?.first_name, ownProfile.data?.last_name]
              .filter(Boolean)
              .join(" ") ||
              user.user_metadata?.name ||
              user.user_metadata?.full_name ||
              user.email?.split("@")[0] ||
              "Minha conta",
          ),
          email: user.email || "",
          professionalId: ownProfessional.data?.id as string | undefined,
          firstName: ownProfile.data?.first_name || undefined,
          lastName: ownProfile.data?.last_name || undefined,
          cpf: ownCpf.data ? formatCpf(ownCpf.data) : undefined,
          birthDate: ownProfile.data?.birth_date || undefined,
          phone: ownProfile.data?.phone || undefined,
          subscription: subscription
            ? {
                status: subscription.status,
                trialEndsAt: subscription.trial_ends_at,
                currentPeriodEndsAt:
                  subscription.current_period_ends_at || undefined,
              }
            : undefined,
          subscriptionCheckedAt: new Date().toISOString(),
          billingCustomerPresent: Boolean(
            ownProfessional.data?.professional_subscriptions &&
            (
              ownProfessional.data.professional_subscriptions as unknown as {
                stripe_customer_id?: string;
              }
            ).stripe_customer_id,
          ),
          billingEnabled: Boolean(
            process.env.STRIPE_SECRET_KEY &&
            process.env.STRIPE_WEBHOOK_SECRET &&
            process.env.STRIPE_PROFESSIONAL_PRICE_ID &&
            process.env.SUPABASE_SERVICE_ROLE_KEY,
          ),
        }
      : null;
    const services = (serviceRows.data || []).map((service) => ({
      id: service.id as ServiceType,
      categoryId: service.category_id as string,
      label: service.label as string,
    }));
    const categories = (categoryRows.data || []).map((category) => ({
      id: category.id as string,
      label: category.label as string,
      description: category.description as string,
    }));
    const serviceGroups: ServiceGroup[] = categories.map((category) => ({
      ...category,
      services: services
        .filter((service) => service.categoryId === category.id)
        .map(({ id, label }) => ({ id, label })),
    }));
    const categoryByService = new Map(
      services.map((service) => [service.id, service.categoryId]),
    );
    const galleryByService = new Map<
      string,
      NonNullable<Professional["gallery"]>
    >();
    for (const image of galleryRows.data || []) {
      const { data } = client.storage
        .from("professional-media")
        .getPublicUrl(image.storage_path);
      const gallery = galleryByService.get(image.professional_service_id) || [];
      gallery.push({ id: image.id, url: data.publicUrl });
      galleryByService.set(image.professional_service_id, gallery);
    }

    const busy: MarketplaceData["busy"] = [];
    for (let offset = 0; ; offset += 1000) {
      const result = await client
        .from("busy_intervals")
        .select("id,professional_id,starts_at,ends_at,kind")
        .gte("ends_at", `${localDate()}T00:00:00-03:00`)
        .lte("starts_at", `${addDays(localDate(), 61)}T00:00:00-03:00`)
        .order("id")
        .range(offset, offset + 999);
      if (result.error) throw new Error("availability");
      busy.push(
        ...(result.data || []).map((interval) => ({
          id: interval.id,
          professionalId: interval.professional_id,
          start: interval.starts_at,
          end: interval.ends_at,
          kind: interval.kind as "booking" | "manual",
        })),
      );
      if ((result.data?.length || 0) < 1000) break;
      if (offset >= 20000) throw new Error("availability capacity");
    }

    const professionals = (professionalServiceRows.data || []).map(
      (service) => {
        const profile = service.professionals as unknown as {
          id: string;
          user_id: string;
          display_name: string;
          avatar_path: string | null;
        };
        const ratings = (reviews.data || []).filter(
          (review) => review.professional_id === profile.id,
        );
        const category = categoryByService.get(
          service.service_type as ServiceType,
        );
        if (!category) throw new Error("unknown service type");
        const avatarUrl = profile.avatar_path
          ? client.storage
              .from("professional-media")
              .getPublicUrl(profile.avatar_path).data.publicUrl
          : undefined;
        return {
          id: service.id as string,
          professionalId: profile.id,
          userId: profile.user_id,
          name: profile.display_name,
          category,
          serviceType: service.service_type as ServiceType,
          title: service.title as string,
          bio: service.description as string,
          neighborhoods: (
            (service.professional_service_regions || []) as {
              region_name: string;
            }[]
          ).map((region) => region.region_name),
          price: service.price_cents as number,
          duration: service.duration_minutes as number,
          buffer: service.buffer_minutes as number,
          status: service.status as "active" | "paused",
          rating: ratings.length
            ? ratings.reduce((sum, review) => sum + Number(review.rating), 0) /
              ratings.length
            : 0,
          reviewCount: ratings.length,
          initials: profile.display_name
            .split(" ")
            .slice(0, 2)
            .map((part) => part[0])
            .join(""),
          avatarUrl,
          gallery: galleryByService.get(service.id) || [],
        };
      },
    );
    const bookings: Booking[] = (bookingRows.data || []).map((booking) => ({
      id: booking.id,
      professionalId: booking.professional_id,
      professionalServiceId: booking.professional_service_id ?? undefined,
      customerId: booking.customer_id,
      customerName: booking.customer_name || "Cliente",
      customerPhone: booking.customer_phone || undefined,
      professionalName: booking.professional_name,
      serviceTitle: booking.service_title,
      start: booking.starts_at,
      end: booking.ends_at,
      price: booking.price_cents,
      neighborhood: booking.neighborhood,
      address: booking.address,
      locationLatitude:
        booking.location_latitude === null ||
        booking.location_latitude === undefined
          ? undefined
          : Number(booking.location_latitude),
      locationLongitude:
        booking.location_longitude === null ||
        booking.location_longitude === undefined
          ? undefined
          : Number(booking.location_longitude),
      notes: booking.notes,
      status: booking.status as BookingStatus,
      createdAt: booking.created_at,
      updatedAt: booking.updated_at,
      rescheduledFromId: booking.rescheduled_from_id ?? undefined,
      cancellationReason: booking.cancellation_reason ?? undefined,
      cancelledBy: booking.cancelled_by ?? undefined,
      rating: booking.review_rating ?? undefined,
      review: booking.review_text ?? undefined,
    }));
    return {
      categories,
      serviceGroups,
      neighborhoods: (regionRows.data || []).map(
        (region) => region.name as string,
      ),
      viewer,
      professionals,
      schedules: (scheduleRows.data || []).map((schedule) => ({
        professionalId: schedule.professional_id,
        weekday: schedule.weekday,
        start: schedule.start_minute,
        end: schedule.end_minute,
      })),
      busy,
      bookings,
      savedAddresses: (addressRows.data || []).map(
        (address): CustomerAddress => ({
          id: address.id,
          label: address.label,
          address: address.address,
          neighborhood: address.neighborhood,
          latitude:
            address.latitude === null || address.latitude === undefined
              ? undefined
              : Number(address.latitude),
          longitude:
            address.longitude === null || address.longitude === undefined
              ? undefined
              : Number(address.longitude),
          notes: address.notes,
          isDefault: address.is_default,
        }),
      ),
      favoriteIds: (favoriteRows.data || []).map(
        (favorite) => favorite.professional_service_id,
      ),
    };
  } catch {
    return emptyMarketplace(
      "Não foi possível carregar o Chamaí. Tente novamente em instantes.",
    );
  }
}
