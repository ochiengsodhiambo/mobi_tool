
import React, { useEffect, useState } from 'react';

import {
  ActivityIndicator,
  Alert,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  Image,
} from 'react-native';

import * as ImagePicker from 'expo-image-picker';
import type { Session } from '@supabase/supabase-js';

import { supabase } from './lib/supabase';

type UserProfile = {
  full_name: string;
  email: string | null;
  role: 'admin' | 'manager' | 'shopping_officer';
  organization_id: string | null;
};

type PurchaseItem = {
  id: string;
  name: string;
  quantity: string;
  unitPrice: string;
  photoUri: string | null;
  photoMimeType: string | null;
};

const formatKES = (amount: number) =>
  new Intl.NumberFormat('en-KE', {
    style: 'currency',
    currency: 'KES',
  }).format(amount);

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Purchase information
  const [shopName, setShopName] = useState('');
  const [shopLocation, setShopLocation] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(
    new Date().toISOString().slice(0, 16)
  );
  const [notes, setNotes] = useState('');

  // Current item being entered
  const [itemName, setItemName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unitPrice, setUnitPrice] = useState('');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [photoMimeType, setPhotoMimeType] = useState<string | null>(null);

  // Items added to the purchase
  const [items, setItems] = useState<PurchaseItem[]>([]);

  async function loadProfile(userId: string) {
    const { data, error } = await supabase
      .from('profiles')
      .select('full_name, email, role, organization_id')
      .eq('id', userId)
      .single();

    if (error) {
      console.log('Profile error:', error.message);
      setProfile(null);
      return;
    }

    setProfile(data as UserProfile);
  }

  useEffect(() => {
    async function initialiseApp() {
      const { data, error } = await supabase.auth.getSession();

      if (error) {
        console.log('Session error:', error.message);
      }

      setSession(data.session);

      if (data.session?.user) {
        await loadProfile(data.session.user.id);
      }

      setLoading(false);
    }

    initialiseApp();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, newSession) => {
      setSession(newSession);

      if (event === 'SIGNED_OUT' || !newSession) {
        setProfile(null);
      } else if (event === 'SIGNED_IN') {
        setTimeout(() => {
          loadProfile(newSession.user.id);
        }, 0);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  async function handleLogin() {
    if (!email.trim() || !password) {
      Alert.alert('Missing details', 'Enter your email and password.');
      return;
    }

    setSaving(true);

    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    setSaving(false);

    if (error) {
      Alert.alert('Login failed', error.message);
    }
  }

  async function handleLogout() {
    const { error } = await supabase.auth.signOut();

    if (error) {
      Alert.alert('Logout failed', error.message);
    }
  }

  // Select an item photo from the phone gallery
  async function choosePhoto() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      quality: 0.7,
    });

    if (!result.canceled && result.assets.length > 0) {
      setPhotoUri(result.assets[0].uri);
      setPhotoMimeType(result.assets[0].mimeType || 'image/jpeg');
    }
  }

  // Take an item photo using the phone camera
  async function takePhoto() {
    const permission = await ImagePicker.requestCameraPermissionsAsync();

    if (!permission.granted) {
      Alert.alert(
        'Camera permission',
        'Please allow camera access to take a photo.'
      );
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      quality: 0.7,
    });

    if (!result.canceled && result.assets.length > 0) {
      setPhotoUri(result.assets[0].uri);
      setPhotoMimeType(result.assets[0].mimeType || 'image/jpeg');
    }
  }

  // Add an item to the purchase list
  function addItem() {
    const qty = Number(quantity);
    const price = Number(unitPrice);

    if (!itemName.trim()) {
      Alert.alert('Missing item', 'Enter the item name.');
      return;
    }

    if (!Number.isFinite(qty) || qty <= 0) {
      Alert.alert('Invalid quantity', 'Enter a quantity greater than zero.');
      return;
    }

    if (!Number.isFinite(price) || price < 0 || !unitPrice.trim()) {
      Alert.alert('Invalid price', 'Enter a valid unit price.');
      return;
    }

    const newItem: PurchaseItem = {
      id: `${Date.now()}-${Math.random()}`,
      name: itemName.trim(),
      quantity,
      unitPrice,
      photoUri,
      photoMimeType,
    };

    setItems(previous => [...previous, newItem]);

    setItemName('');
    setQuantity('1');
    setUnitPrice('');
    setPhotoUri(null);
    setPhotoMimeType(null);
  }

  function removeItem(itemId: string) {
    setItems(previous => previous.filter(item => item.id !== itemId));
  }

  const grandTotal = items.reduce((total, item) => {
    return total + Number(item.quantity) * Number(item.unitPrice);
  }, 0);

  // Save transaction, upload photos, save items and submit
  async function savePurchase() {
    if (!session?.user || !profile) return;

    if (!shopName.trim()) {
      Alert.alert('Missing shop', 'Enter the shop name.');
      return;
    }

    if (!purchaseDate.trim() || isNaN(new Date(purchaseDate).getTime())) {
      Alert.alert(
        'Invalid date',
        'Enter a valid date and time in YYYY-MM-DDTHH:mm format.'
      );
      return;
    }

    if (items.length === 0) {
      Alert.alert('No items', 'Add at least one purchased item.');
      return;
    }

    setSaving(true);

    let transactionId: string | null = null;

    try {
      // 1. Create a draft transaction
      const { data: transaction, error: transactionError } =
        await supabase
          .from('shopping_transactions')
          .insert({
            organization_id: profile.organization_id,
            shopper_id: session.user.id,
            created_by: session.user.id,
            shopper_name: profile.full_name,
            shop_name: shopName.trim(),
            shop_location: shopLocation.trim(),
            purchased_at: new Date(purchaseDate).toISOString(),
            status: 'draft',
            notes: notes.trim(),
          })
          .select('id')
          .single();

      if (transactionError) throw transactionError;

      transactionId = transaction.id;

      // 2. Upload photos and save each item
      for (let index = 0; index < items.length; index++) {
        const item = items[index];

        let storedPhotoPath: string | null = null;

        if (item.photoUri) {
          const mimeType = item.photoMimeType || 'image/jpeg';
          const extension = mimeType.split('/')[1] || 'jpg';

          const photoPath =
            `${profile.organization_id}/${transaction.id}/` +
            `${Date.now()}_${index}.${extension}`;

          const response = await fetch(item.photoUri);
          const photoBlob = await response.blob();

          const { error: uploadError } = await supabase.storage
            .from('purchase-photos')
            .upload(photoPath, photoBlob, {
              contentType: mimeType,
              upsert: false,
            });

          if (uploadError) throw uploadError;

          storedPhotoPath = photoPath;
        }

        const { error: itemError } = await supabase
          .from('shopping_items')
          .insert({
            transaction_id: transaction.id,
            item_name: item.name,
            quantity: Number(item.quantity),
            unit_price: Number(item.unitPrice),
            photo_path: storedPhotoPath,
          });

        if (itemError) throw itemError;
      }

      // 3. Submit the completed transaction for approval
      const { error: submitError } = await supabase
        .from('shopping_transactions')
        .update({
          status: 'submitted',
          submitted_at: new Date().toISOString(),
        })
        .eq('id', transaction.id);

      if (submitError) throw submitError;

      Alert.alert(
        'Purchase submitted',
        `Your purchase has been submitted successfully.\nTotal: ${formatKES(grandTotal)}`
      );

      // Reset the form
      setShopName('');
      setShopLocation('');
      setPurchaseDate(new Date().toISOString().slice(0, 16));
      setNotes('');
      setItems([]);
    } catch (error: any) {
      console.log('Purchase error:', error.message);

      Alert.alert(
        'Purchase not completed',
        transactionId
          ? `A draft transaction was created, but saving or submission failed. Please contact your administrator before retrying.\n\n${error.message}`
          : error.message
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator size="large" color="#087E6B" />
        <Text>Connecting to your account...</Text>
      </SafeAreaView>
    );
  }

  // Login screen
  if (!session) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loginContainer}>
          <Text style={styles.appTitle}>Shopping Purchase Register</Text>
          <Text style={styles.subtitle}>
            Organisational Shopping Management
          </Text>

          <Text style={styles.label}>Email address</Text>
          <TextInput
            style={styles.input}
            placeholder="Enter your email"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
          />

          <Text style={styles.label}>Password</Text>
          <TextInput
            style={styles.input}
            placeholder="Enter your password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
          />

          <TouchableOpacity
            style={styles.primaryButton}
            onPress={handleLogin}
            disabled={saving}
          >
            {saving
              ? <ActivityIndicator color="#FFFFFF" />
              : <Text style={styles.buttonText}>LOGIN</Text>}
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  if (!profile || !profile.organization_id) {
    return (
      <SafeAreaView style={styles.center}>
        <Text style={styles.heading}>Account not configured</Text>
        <Text>Your organisation profile is incomplete.</Text>
        <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
          <Text style={styles.buttonText}>LOGOUT</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  // Managers will get the approval screen in a later stage
  if (profile.role === 'manager') {
    return (
      <SafeAreaView style={styles.center}>
        <Text style={styles.appTitle}>Shopping Purchase Register</Text>
        <Text style={styles.subtitle}>Manager Dashboard</Text>
        <Text>Purchase review and approval will be added in the next stage.</Text>

        <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
          <Text style={styles.buttonText}>LOGOUT</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.appTitle}>Shopping Purchase Register</Text>
        <Text style={styles.subtitle}>
          Welcome, {profile.full_name} ({profile.role})
        </Text>

        <Text style={styles.sectionTitle}>1. Purchase Information</Text>

        <Text style={styles.label}>Shop name *</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. Naivas Supermarket"
          value={shopName}
          onChangeText={setShopName}
        />

        <Text style={styles.label}>Shop location</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. Nyali, Mombasa"
          value={shopLocation}
          onChangeText={setShopLocation}
        />

        <Text style={styles.label}>Purchase date and time *</Text>
        <TextInput
          style={styles.input}
          value={purchaseDate}
          onChangeText={setPurchaseDate}
          placeholder="YYYY-MM-DDTHH:mm"
        />
        <Text style={styles.helper}>
          Format: 2026-12-30T14:30
        </Text>

        <Text style={styles.label}>Notes</Text>
        <TextInput
          style={[styles.input, styles.multiline]}
          placeholder="Additional purchase information"
          value={notes}
          onChangeText={setNotes}
          multiline
        />

        <Text style={styles.sectionTitle}>2. Add Purchased Items</Text>

        <Text style={styles.label}>Item name *</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. Printing paper"
          value={itemName}
          onChangeText={setItemName}
        />

        <View style={styles.row}>
          <View style={styles.half}>
            <Text style={styles.label}>Quantity *</Text>
            <TextInput
              style={styles.input}
              placeholder="1"
              value={quantity}
              onChangeText={setQuantity}
              keyboardType="decimal-pad"
            />
          </View>

          <View style={styles.half}>
            <Text style={styles.label}>Unit price (KES) *</Text>
            <TextInput
              style={styles.input}
              placeholder="0.00"
              value={unitPrice}
              onChangeText={setUnitPrice}
              keyboardType="decimal-pad"
            />
          </View>
        </View>

        <Text style={styles.label}>Item photo</Text>

        <View style={styles.row}>
          <TouchableOpacity
            style={styles.secondaryButton}
            onPress={choosePhoto}
          >
            <Text style={styles.secondaryButtonText}>Choose Photo</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.secondaryButton}
            onPress={takePhoto}
          >
            <Text style={styles.secondaryButtonText}>Take Photo</Text>
          </TouchableOpacity>
        </View>

        {photoUri && (
          <Image source={{ uri: photoUri }} style={styles.photoPreview} />
        )}

        <TouchableOpacity style={styles.addButton} onPress={addItem}>
          <Text style={styles.buttonText}>+ ADD ITEM</Text>
        </TouchableOpacity>

        <Text style={styles.sectionTitle}>3. Purchase Items</Text>

        {items.length === 0 ? (
          <Text style={styles.emptyText}>
            No items added yet.
          </Text>
        ) : (
          items.map((item, index) => {
            const lineTotal =
              Number(item.quantity) * Number(item.unitPrice);

            return (
              <View key={item.id} style={styles.itemCard}>
                <View style={styles.itemDetails}>
                  <Text style={styles.itemTitle}>
                    {index + 1}. {item.name}
                  </Text>
                  <Text style={styles.itemText}>
                    Quantity: {item.quantity}
                  </Text>
                  <Text style={styles.itemText}>
                    Unit price: {formatKES(Number(item.unitPrice))}
                  </Text>
                  <Text style={styles.itemTotal}>
                    Total: {formatKES(lineTotal)}
                  </Text>
                  {item.photoUri && (
                    <Image
                      source={{ uri: item.photoUri }}
                      style={styles.itemPhoto}
                    />
                  )}
                </View>

                <TouchableOpacity onPress={() => removeItem(item.id)}>
                  <Text style={styles.removeText}>REMOVE</Text>
                </TouchableOpacity>
              </View>
            );
          })
        )}

        <View style={styles.totalCard}>
          <Text style={styles.totalLabel}>GRAND TOTAL</Text>
          <Text style={styles.totalAmount}>
            {formatKES(grandTotal)}
          </Text>
          <Text style={styles.helper}>
            {items.length} item(s)
          </Text>
        </View>

        <TouchableOpacity
          style={styles.primaryButton}
          onPress={savePurchase}
          disabled={saving}
        >
          {saving
            ? <ActivityIndicator color="#FFFFFF" />
            : <Text style={styles.buttonText}>SUBMIT PURCHASE</Text>}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.logoutButton}
          onPress={handleLogout}
        >
          <Text style={styles.buttonText}>LOGOUT</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F3F6F5',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 25,
    backgroundColor: '#F3F6F5',
  },
  loginContainer: {
    flex: 1,
    justifyContent: 'center',
    padding: 25,
  },
  content: {
    padding: 20,
    paddingBottom: 40,
  },
  appTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#087E6B',
    textAlign: 'center',
    marginBottom: 8,
  },
  subtitle: {
    color: '#66736F',
    textAlign: 'center',
    marginBottom: 25,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#087E6B',
    marginTop: 20,
    marginBottom: 15,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#263B35',
    marginBottom: 7,
  },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D5DEDA',
    borderRadius: 8,
    padding: 13,
    fontSize: 15,
    marginBottom: 15,
  },
  multiline: {
    minHeight: 75,
    textAlignVertical: 'top',
  },
  helper: {
    fontSize: 12,
    color: '#78847F',
    marginTop: -10,
    marginBottom: 15,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  half: {
    flex: 1,
  },
  primaryButton: {
    backgroundColor: '#087E6B',
    padding: 16,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 20,
  },
  addButton: {
    backgroundColor: '#315D80',
    padding: 14,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 12,
  },
  secondaryButton: {
    flex: 1,
    backgroundColor: '#E1ECE8',
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 12,
  },
  secondaryButtonText: {
    color: '#087E6B',
    fontWeight: '600',
  },
  buttonText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
  },
  photoPreview: {
    width: 120,
    height: 120,
    borderRadius: 8,
    marginBottom: 12,
  },
  emptyText: {
    color: '#78847F',
    textAlign: 'center',
    padding: 20,
  },
  itemCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    padding: 14,
    marginBottom: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  itemDetails: {
    flex: 1,
  },
  itemTitle: {
    fontWeight: 'bold',
    fontSize: 16,
    color: '#263B35',
    marginBottom: 6,
  },
  itemText: {
    color: '#66736F',
    marginTop: 3,
  },
  itemTotal: {
    color: '#087E6B',
    fontWeight: 'bold',
    marginTop: 6,
  },
  itemPhoto: {
    width: 75,
    height: 75,
    borderRadius: 6,
    marginTop: 10,
  },
  removeText: {
    color: '#B33A3A',
    fontWeight: 'bold',
    fontSize: 12,
    paddingLeft: 10,
  },
  totalCard: {
    backgroundColor: '#E1ECE8',
    padding: 18,
    borderRadius: 10,
    marginTop: 15,
  },
  totalLabel: {
    color: '#315D80',
    fontWeight: 'bold',
  },
  totalAmount: {
    fontSize: 25,
    fontWeight: 'bold',
    color: '#087E6B',
    marginTop: 8,
  },
  logoutButton: {
    backgroundColor: '#B33A3A',
    padding: 14,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 25,
  },
  heading: {
    fontSize: 22,
    fontWeight: 'bold',
    marginBottom: 12,
  },
});
